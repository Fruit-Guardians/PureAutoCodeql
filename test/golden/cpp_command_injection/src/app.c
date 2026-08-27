#include <stdlib.h>

int main(void) {
    const char *command = getenv("USER_COMMAND");
    system(command);
    return 0;
}
