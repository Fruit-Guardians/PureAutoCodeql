import os
import pickle


def vulnerable() -> object:
    payload = os.getenv("USER_PAYLOAD")
    return pickle.loads(payload)
