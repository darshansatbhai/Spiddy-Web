"""
SpiddyWeb template context processors.
"""

import os
from django.conf import settings


def tailwind_mode(request):
    """Auto-switch from Tailwind CDN to compiled output.css once built."""
    compiled_path = os.path.join(settings.BASE_DIR, 'drop', 'static', 'drop', 'css', 'output.css')
    use_compiled = getattr(settings, 'USE_COMPILED_TAILWIND', False) or os.path.exists(compiled_path)
    return {'use_compiled_tailwind': use_compiled}
