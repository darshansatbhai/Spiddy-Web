import json
import os
import random
from django.shortcuts import render


def slinger_view(request):
    random_pin = f"{random.randint(0, 999999):06d}"
    ice_servers = [
        {"urls": "stun:stun.l.google.com:19302"},
        {"urls": "stun:stun1.l.google.com:19302"},
        {"urls": "stun:stun.cloudflare.com:3478"},
    ]
    turn_url = os.environ.get('TURN_URL', '').strip()
    turn_user = os.environ.get('TURN_USERNAME', '').strip()
    turn_cred = os.environ.get('TURN_CREDENTIAL', '').strip()
    if turn_url:
        turn_entry = {"urls": turn_url}
        if turn_user:
            turn_entry["username"] = turn_user
        if turn_cred:
            turn_entry["credential"] = turn_cred
        ice_servers.append(turn_entry)

    return render(request, 'drop/slinger.html', {
        'random_pin': random_pin,
        'ice_servers_json': json.dumps(ice_servers),
    })
