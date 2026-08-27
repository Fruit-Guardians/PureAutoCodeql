import os


def vulnerable() -> int:
    path = os.getenv("USER_FILE")
    return os.open(path, os.O_RDONLY)
