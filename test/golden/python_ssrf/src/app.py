import os

import requests


def vulnerable() -> object:
    url = os.getenv("USER_URL")
    return requests.get(url)
