public class CommandInjection {
    public static int vulnerable() throws Exception {
        String command = System.getenv("USER_COMMAND");
        Runtime.getRuntime().exec(command);
        return 0;
    }
}
