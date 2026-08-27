#include <stdlib.h>

int main(void) {
    int size = 8;
    void *buffer = malloc(size);
    return buffer == NULL;
}
