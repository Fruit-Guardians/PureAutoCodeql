#include <stdlib.h>

int main(void) {
    const char *raw_size = getenv("USER_SIZE");
    int size = atoi(raw_size);
    void *buffer = malloc(size);
    return buffer == NULL;
}
