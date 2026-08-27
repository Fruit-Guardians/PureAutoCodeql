import os


def fixed() -> int:
    return os.open("safe.txt", os.O_RDONLY)
