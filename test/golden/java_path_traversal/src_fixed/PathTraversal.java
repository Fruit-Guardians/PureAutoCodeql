import java.io.File;

public class PathTraversal {
    public static String fixed() throws Exception {
        return new File("safe-name").getCanonicalPath();
    }
}
