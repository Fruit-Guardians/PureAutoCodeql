#include <stdio.h>

int main(void) {
    const char *command = "echo safe";
    FILE *process = popen(command, "r");
    return process == NULL;
}
