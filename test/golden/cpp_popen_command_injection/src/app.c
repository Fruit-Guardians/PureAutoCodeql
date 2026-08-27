#include <stdlib.h>
#include <stdio.h>

int main(void) {
    const char *command = getenv("USER_COMMAND");
    FILE *process = popen(command, "r");
    return process == NULL;
}
