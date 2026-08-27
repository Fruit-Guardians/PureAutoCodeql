#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *path = getenv("USER_FILE");
    FILE *file = fopen(path, "r");
    return file == NULL;
}
