#include <stdio.h>

int main(void) {
    const char *path = "safe.txt";
    FILE *file = fopen(path, "r");
    return file == NULL;
}
