import os
import sqlite3


def vulnerable() -> None:
    database = os.getenv("USER_DATABASE")
    sqlite3.connect(database)
