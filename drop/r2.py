"""
Cloudflare R2 (S3-compatible) helper utilities for SpiddyWeb.

Supports direct browser-to-R2 presigned uploads (single PUT and multipart for
2GB+ files), presigned downloads/previews, and safe object deletion.
When R2 is not configured, ``is_r2_enabled()`` returns False and views fall
back cleanly to Django's default local storage.
"""

import os
import uuid

import boto3
from botocore.client import Config
from django.conf import settings


MULTIPART_THRESHOLD_BYTES = 50 * 1024 * 1024   # Use multipart above 50 MB
MULTIPART_PART_SIZE_BYTES = 16 * 1024 * 1024   # 16 MB per part (R2 min is 5 MB)


def is_r2_enabled():
    return bool(getattr(settings, 'USE_R2', False))


def get_r2_client():
    return boto3.client(
        's3',
        endpoint_url=settings.AWS_S3_ENDPOINT_URL,
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name='auto',
        config=Config(
            signature_version='s3v4',
            s3={'addressing_style': 'path'},
        ),
    )


def build_object_key(filename, prefix='drops'):
    safe_name = os.path.basename(filename or 'file').replace('\\', '_').replace('/', '_')
    return f'{prefix}/{uuid.uuid4().hex}_{safe_name}'


def create_presigned_put(object_key, content_type='application/octet-stream', expires_in=3600):
    client = get_r2_client()
    return client.generate_presigned_url(
        ClientMethod='put_object',
        Params={
            'Bucket': settings.AWS_STORAGE_BUCKET_NAME,
            'Key': object_key,
            'ContentType': content_type or 'application/octet-stream',
        },
        ExpiresIn=expires_in,
    )


def create_multipart_upload(object_key, file_size, content_type='application/octet-stream', expires_in=3600):
    client = get_r2_client()
    resp = client.create_multipart_upload(
        Bucket=settings.AWS_STORAGE_BUCKET_NAME,
        Key=object_key,
        ContentType=content_type or 'application/octet-stream',
    )
    upload_id = resp['UploadId']
    total_parts = max(1, (file_size + MULTIPART_PART_SIZE_BYTES - 1) // MULTIPART_PART_SIZE_BYTES)
    part_urls = []
    for part_number in range(1, total_parts + 1):
        url = client.generate_presigned_url(
            ClientMethod='upload_part',
            Params={
                'Bucket': settings.AWS_STORAGE_BUCKET_NAME,
                'Key': object_key,
                'UploadId': upload_id,
                'PartNumber': part_number,
            },
            ExpiresIn=expires_in,
        )
        part_urls.append({'part_number': part_number, 'url': url})

    return {
        'upload_id': upload_id,
        'part_size': MULTIPART_PART_SIZE_BYTES,
        'total_parts': total_parts,
        'part_urls': part_urls,
    }


def complete_multipart_upload(object_key, upload_id, parts):
    """Finalize an R2 multipart upload. ``parts`` = [{'PartNumber': int, 'ETag': str}]."""
    client = get_r2_client()
    sorted_parts = sorted(parts, key=lambda p: int(p['PartNumber']))
    client.complete_multipart_upload(
        Bucket=settings.AWS_STORAGE_BUCKET_NAME,
        Key=object_key,
        UploadId=upload_id,
        MultipartUpload={'Parts': sorted_parts},
    )


def abort_multipart_upload(object_key, upload_id):
    try:
        client = get_r2_client()
        client.abort_multipart_upload(
            Bucket=settings.AWS_STORAGE_BUCKET_NAME,
            Key=object_key,
            UploadId=upload_id,
        )
    except Exception:
        pass


def head_object(object_key):
    client = get_r2_client()
    return client.head_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=object_key)


def create_presigned_get(object_key, filename=None, inline=False, expires_in=900):
    client = get_r2_client()
    params = {
        'Bucket': settings.AWS_STORAGE_BUCKET_NAME,
        'Key': object_key,
    }
    if filename:
        disposition = 'inline' if inline else 'attachment'
        safe_name = os.path.basename(filename).replace('"', '')
        params['ResponseContentDisposition'] = f'{disposition}; filename="{safe_name}"'
    return client.generate_presigned_url(
        ClientMethod='get_object',
        Params=params,
        ExpiresIn=expires_in,
    )


def delete_object(object_key):
    try:
        client = get_r2_client()
        client.delete_object(Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=object_key)
    except Exception:
        pass
