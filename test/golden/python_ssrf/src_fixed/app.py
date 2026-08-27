import requests


def fixed() -> object:
    return requests.get("https://example.com/health")
