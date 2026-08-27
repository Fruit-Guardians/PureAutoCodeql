import pickle


def fixed() -> object:
    return pickle.loads(b"safe")
