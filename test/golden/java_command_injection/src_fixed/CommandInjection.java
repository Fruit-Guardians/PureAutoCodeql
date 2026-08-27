public class CommandInjection {
    public static int fixed() throws Exception {
        Runtime.getRuntime().exec("echo safe");
        return 0;
    }
}
