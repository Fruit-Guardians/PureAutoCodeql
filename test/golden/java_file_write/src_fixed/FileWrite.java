import java.io.FileOutputStream;

public class FileWrite {
    public static FileOutputStream fixed() throws Exception {
        return new FileOutputStream("safe.txt");
    }
}
