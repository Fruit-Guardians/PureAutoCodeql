import os


def fixed() -> int:
    command = "echo safe"
    return os.system(command)
