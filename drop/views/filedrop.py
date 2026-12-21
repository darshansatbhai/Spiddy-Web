"""
FileDrop views — upload, download, preview, and success pages.
"""

import json
import mimetypes
import os

from django.conf import settings
from django.core.cache import cache
from django.core.files.base import File
from django.db.models import F
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.clickjacking import xframe_options_sameorigin

from ..constants import (
    BLOCKED_EXTENSIONS,
    MAX_FILE_SIZE,
    MAX_UPLOAD_BYTES_PER_HOUR,
    MAX_UPLOADS_PER_HOUR,
)
from ..models import FileDrop
from .. import r2
from ..utils import (
    check_pin_rate_limit,
    delete_expired,
    file_info_from_drop,
    fmt_size,
    get_client_ip,
    get_preview_type,
    record_failed_pin,
)


def upload_view(request):
    is_ajax = request.headers.get('X-Requested-With') == 'XMLHttpRequest'
    if request.method == 'POST':
        if not request.FILES.get('file'):
            if is_ajax:
                return JsonResponse({'status': 'error', 'message': 'No file selected.'})
            return render(request, 'drop/upload.html')

        ip = get_client_ip(request)
        upload_key = f'uploads_{ip}'
        size_key = f'upload_bytes_{ip}'
        uploads = cache.get(upload_key, 0)
        upload_bytes = cache.get(size_key, 0)

        # We only rate limit the initiation of an upload (chunk_index == 0) to avoid limiting individual chunks
        chunk_index = int(request.POST.get('chunk_index', 0))
        total_chunks = int(request.POST.get('total_chunks', 1))
        upload_id = request.POST.get('upload_id', '')

        if chunk_index == 0 and uploads >= MAX_UPLOADS_PER_HOUR:
            msg = 'Upload limit reached. Max 10 uploads per hour.'
            if is_ajax:
                return JsonResponse({'status': 'error', 'message': msg})
            return render(request, 'drop/upload.html', {'error': msg})

        if chunk_index == 0 and upload_bytes >= MAX_UPLOAD_BYTES_PER_HOUR:
            msg = 'Hourly data limit reached. Max 5 GB per hour.'
            if is_ajax:
                return JsonResponse({'status': 'error', 'message': msg})
            return render(request, 'drop/upload.html', {'error': msg})

        uploaded_file = request.FILES['file']
        filename = request.POST.get('filename', uploaded_file.name)

        # Check extensions early
        ext = os.path.splitext(filename)[1].lower()
        if ext in BLOCKED_EXTENSIONS:
            msg = f'File type "{ext}" is not allowed for security reasons.'
            if is_ajax:
                return JsonResponse({'status': 'error', 'message': msg})
            return render(request, 'drop/upload.html', {'error': msg})

        # Append chunk to temporary file
        temp_dir = os.path.join(settings.MEDIA_ROOT, 'temp_uploads')
        os.makedirs(temp_dir, exist_ok=True)

        # Security: sanitize upload_id
        safe_upload_id = "".join(c for c in upload_id if c.isalnum())
        if not safe_upload_id:
            return JsonResponse({'status': 'error', 'message': 'Invalid upload ID.'})

        temp_path = os.path.join(temp_dir, f"{safe_upload_id}.part")

        # Write chunk
        with open(temp_path, 'ab') as f:
            for chunk in uploaded_file.chunks():
                f.write(chunk)

        # Check size limit so far
        if os.path.getsize(temp_path) > MAX_FILE_SIZE:
            os.remove(temp_path)
            return JsonResponse({'status': 'error', 'message': 'File exceeds 2GB limit.'})

        # If it's the last chunk, finalize the file
        if chunk_index == total_chunks - 1:
            try:
                expires_hours = int(request.POST.get('expires_hours', 24))
            except (ValueError, TypeError):
                expires_hours = 24
            if expires_hours not in (1, 6, 24, 168):
                expires_hours = 24
            one_time = request.POST.get('one_time') in ('true', 'on')
            raw_password = request.POST.get('password', '').strip()

            drop = FileDrop(
                original_filename=filename,
                expires_hours=expires_hours,
                one_time=one_time,
            )
            drop.set_password(raw_password)

            with open(temp_path, 'rb') as f:
                drop.file.save(filename, File(f), save=True)

            os.remove(temp_path)
            cache.set(upload_key, uploads + 1, 3600)
            cache.set(size_key, upload_bytes + drop.file.size, 3600)
            share_url = request.build_absolute_uri(f'/get/{drop.pin}/')

            if is_ajax:
                return JsonResponse({
                    'status': 'success',
                    'pin': drop.pin,
                    'filename': filename,
                    'share_url': share_url,
                    'expires_hours': expires_hours,
                    'one_time': one_time,
                    'redirect_url': f'/upload/success/{drop.pin}/',
                })
            return redirect('upload_success', pin=drop.pin)

        # Acknowledge successful chunk
        return JsonResponse({'status': 'chunk_success'})

    return render(request, 'drop/upload.html')


def upload_presign_view(request):
    """Return presigned Cloudflare R2 upload URL(s) (single PUT or multipart)."""
    if request.method != 'POST':
        return JsonResponse({'status': 'error', 'message': 'POST required.'}, status=405)

    if not r2.is_r2_enabled():
        return JsonResponse({'status': 'fallback', 'mode': 'server'})

    try:
        payload = json.loads(request.body.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return JsonResponse({'status': 'error', 'message': 'Invalid JSON payload.'}, status=400)

    filename = str(payload.get('filename', '')).strip()
    content_type = str(payload.get('content_type', 'application/octet-stream')).strip()
    try:
        file_size = int(payload.get('file_size', 0))
    except (TypeError, ValueError):
        return JsonResponse({'status': 'error', 'message': 'Invalid file size.'}, status=400)

    if not filename or file_size <= 0:
        return JsonResponse({'status': 'error', 'message': 'Filename and size required.'}, status=400)

    if file_size > MAX_FILE_SIZE:
        return JsonResponse({'status': 'error', 'message': 'File exceeds 2GB limit.'}, status=400)

    ext = os.path.splitext(filename)[1].lower()
    if ext in BLOCKED_EXTENSIONS:
        return JsonResponse({'status': 'error', 'message': f'File type "{ext}" is not allowed for security reasons.'}, status=400)

    ip = get_client_ip(request)
    uploads = cache.get(f'uploads_{ip}', 0)
    upload_bytes = cache.get(f'upload_bytes_{ip}', 0)
    if uploads >= MAX_UPLOADS_PER_HOUR:
        return JsonResponse({'status': 'error', 'message': 'Upload limit reached. Max 10 uploads per hour.'}, status=429)
    if upload_bytes + file_size > MAX_UPLOAD_BYTES_PER_HOUR:
        return JsonResponse({'status': 'error', 'message': 'Hourly data limit reached. Max 5 GB per hour.'}, status=429)

    object_key = r2.build_object_key(filename, prefix='drops')
    if file_size >= r2.MULTIPART_THRESHOLD_BYTES:
        mp = r2.create_multipart_upload(object_key, file_size, content_type)
        return JsonResponse({
            'status': 'success',
            'mode': 'r2',
            'multipart': True,
            'object_key': object_key,
            **mp,
        })

    put_url = r2.create_presigned_put(object_key, content_type)
    return JsonResponse({
        'status': 'success',
        'mode': 'r2',
        'multipart': False,
        'object_key': object_key,
        'upload_url': put_url,
    })


def upload_complete_view(request):
    """Finalize direct R2 upload and create the FileDrop DB record."""
    if request.method != 'POST':
        return JsonResponse({'status': 'error', 'message': 'POST required.'}, status=405)
    if not r2.is_r2_enabled():
        return JsonResponse({'status': 'error', 'message': 'R2 storage is not enabled.'}, status=400)

    try:
        payload = json.loads(request.body.decode('utf-8') or '{}')
    except json.JSONDecodeError:
        return JsonResponse({'status': 'error', 'message': 'Invalid JSON payload.'}, status=400)

    object_key = str(payload.get('object_key', '')).strip()
    filename = str(payload.get('filename', '')).strip() or os.path.basename(object_key)
    upload_id = payload.get('upload_id')
    parts = payload.get('parts')

    if not object_key.startswith('drops/'):
        return JsonResponse({'status': 'error', 'message': 'Invalid object key.'}, status=400)

    ext = os.path.splitext(filename)[1].lower()
    if ext in BLOCKED_EXTENSIONS:
        r2.delete_object(object_key)
        return JsonResponse({'status': 'error', 'message': f'File type "{ext}" is not allowed.'}, status=400)

    try:
        if upload_id and parts:
            r2.complete_multipart_upload(object_key, upload_id, parts)
        meta = r2.head_object(object_key)
        actual_size = int(meta.get('ContentLength', 0))
    except Exception as exc:
        if upload_id:
            r2.abort_multipart_upload(object_key, upload_id)
        return JsonResponse({'status': 'error', 'message': f'Failed to finalize upload: {exc}'}, status=400)

    if actual_size <= 0 or actual_size > MAX_FILE_SIZE:
        r2.delete_object(object_key)
        return JsonResponse({'status': 'error', 'message': 'File exceeds 2GB limit.'}, status=400)

    try:
        expires_hours = int(payload.get('expires_hours', 24))
    except (ValueError, TypeError):
        expires_hours = 24
    if expires_hours not in (1, 6, 24, 168):
        expires_hours = 24
    one_time = bool(payload.get('one_time', False))
    raw_password = str(payload.get('password', '')).strip()

    drop = FileDrop(
        file=object_key,
        original_filename=filename,
        expires_hours=expires_hours,
        one_time=one_time,
    )
    drop.set_password(raw_password)
    drop.save()

    ip = get_client_ip(request)
    cache.set(f'uploads_{ip}', cache.get(f'uploads_{ip}', 0) + 1, 3600)
    cache.set(f'upload_bytes_{ip}', cache.get(f'upload_bytes_{ip}', 0) + actual_size, 3600)
    share_url = request.build_absolute_uri(f'/get/{drop.pin}/')

    return JsonResponse({
        'status': 'success',
        'pin': drop.pin,
        'filename': filename,
        'share_url': share_url,
        'expires_hours': expires_hours,
        'one_time': one_time,
        'redirect_url': f'/upload/success/{drop.pin}/',
    })


def upload_abort_view(request):
    """Abort an incomplete R2 multipart upload cleanly."""
    if request.method != 'POST' or not r2.is_r2_enabled():
        return JsonResponse({'status': 'ok'})
    try:
        payload = json.loads(request.body.decode('utf-8') or '{}')
        object_key = str(payload.get('object_key', '')).strip()
        upload_id = str(payload.get('upload_id', '')).strip()
        if object_key.startswith('drops/') and upload_id:
            r2.abort_multipart_upload(object_key, upload_id)
    except Exception:
        pass
    return JsonResponse({'status': 'ok'})


def success_view(request, pin):
    drop = get_object_or_404(FileDrop, pin=pin)
    if drop.is_expired():
        delete_expired(drop)
        return redirect('upload')
    return render(request, 'drop/success.html', {
        'pin': drop.pin,
        'filename': drop.original_filename or os.path.basename(drop.file.name),
        'share_url': request.build_absolute_uri(f'/get/{drop.pin}/'),
        'expires_hours': drop.expires_hours,
        'one_time': drop.one_time,
    })


def get_file_view(request, pin):
    """Direct share link — shows file info without requiring PIN entry."""
    ip = get_client_ip(request)
    locked, msg = check_pin_rate_limit(ip)
    if locked:
        return render(request, 'drop/download.html', {'error': msg})
    try:
        drop = FileDrop.objects.get(pin=pin)
        if drop.is_expired():
            delete_expired(drop)
            return render(request, 'drop/download.html', {'error': 'This link has expired.'})
        if drop.one_time and drop.download_count >= 1:
            return render(request, 'drop/download.html', {
                'error': 'This file was a one-time download and has already been retrieved.'
            })
        return render(request, 'drop/download.html', {'file_info': file_info_from_drop(drop)})
    except FileDrop.DoesNotExist:
        record_failed_pin(ip)
        return render(request, 'drop/download.html', {'error': 'Invalid link. File does not exist.'})


@xframe_options_sameorigin
def file_preview_view(request, pin):
    drop = get_object_or_404(FileDrop, pin=pin)
    if drop.is_expired():
        delete_expired(drop)
        return HttpResponse('Expired', status=410)
    filename = drop.original_filename or os.path.basename(drop.file.name)
    preview_type = get_preview_type(filename)
    if not preview_type:
        return HttpResponse('Preview not available', status=415)
    if r2.is_r2_enabled():
        return redirect(r2.create_presigned_get(drop.file.name, filename=filename, inline=True, expires_in=300))
    content_type, _ = mimetypes.guess_type(filename)
    response = FileResponse(drop.file.open('rb'), content_type=content_type or 'application/octet-stream')
    response['Content-Disposition'] = f'inline; filename="{filename}"'
    return response


def download_view(request):
    error = None
    file_info = None
    if request.method == 'POST':
        ip = get_client_ip(request)
        locked, msg = check_pin_rate_limit(ip)
        if locked:
            return render(request, 'drop/download.html', {'error': msg})
        pin = "".join(c for c in request.POST.get('pin', '') if c.isdigit())
        pwd = request.POST.get('password', '').strip()
        try:
            drop = FileDrop.objects.get(pin=pin)
            if drop.is_expired():
                delete_expired(drop)
                error = 'This PIN has expired.'
            elif drop.one_time and drop.download_count >= 1:
                error = 'This file was a one-time download and has already been retrieved.'
            elif drop.password and not drop.verify_password(pwd):
                error = '🔒 Incorrect password for this drop.'
                file_info = file_info_from_drop(drop)
                file_info['password_required'] = True
            else:
                cache.delete(f'pin_attempts_{ip}')
                file_info = file_info_from_drop(drop)
        except FileDrop.DoesNotExist:
            error = record_failed_pin(ip)
    return render(request, 'drop/download.html', {'error': error, 'file_info': file_info})


def file_download_view(request, pin):
    """Serves the actual file bytes; called by JS fetch for progress tracking."""
    ip = get_client_ip(request)
    locked, _ = check_pin_rate_limit(ip)
    if locked:
        return HttpResponse('Too many requests', status=429)
    try:
        drop = FileDrop.objects.get(pin=pin)
        if drop.is_expired():
            delete_expired(drop)
            return HttpResponse('Expired', status=410)
        if drop.one_time and drop.download_count >= 1:
            return HttpResponse('Already downloaded', status=410)

        # Verify password if required
        pwd = request.GET.get('password', '') or request.POST.get('password', '')
        if drop.password and not drop.verify_password(pwd):
            return HttpResponse('Password required or invalid', status=403)

        filename = drop.original_filename or os.path.basename(drop.file.name)
        content_type, _ = mimetypes.guess_type(filename)

        # Direct R2 presigned download (zero server RAM/egress)
        if r2.is_r2_enabled():
            signed_url = r2.create_presigned_get(drop.file.name, filename=filename, inline=False, expires_in=300)
            FileDrop.objects.filter(pk=drop.pk).update(download_count=F('download_count') + 1)
            # Note: one-time drops are blocked on future requests by download_count >= 1
            # and purged by R2 lifecycle rules / cleanup task so download completes reliably.
            return redirect(signed_url)

        if drop.one_time:
            FileDrop.objects.filter(pk=drop.pk).update(download_count=F('download_count') + 1)
            response = FileResponse(drop.file.open('rb'), as_attachment=True, filename=filename, content_type=content_type or 'application/octet-stream')
            return response
        FileDrop.objects.filter(pk=drop.pk).update(download_count=F('download_count') + 1)
        return FileResponse(drop.file.open('rb'), as_attachment=True, filename=filename)
    except FileDrop.DoesNotExist:
        record_failed_pin(ip)
        return HttpResponse('Not found', status=404)
