import java.io.FileOutputStream;

public class FileWrite {
    public static FileOutputStream vulnerable() throws Exception {
        String path = System.getenv("USER_FILE");
        return new FileOutputStream(path);
    }
}
