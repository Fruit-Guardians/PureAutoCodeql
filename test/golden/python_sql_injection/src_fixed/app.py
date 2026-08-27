import sqlite3


def fixed() -> None:
    sqlite3.connect(":memory:")
