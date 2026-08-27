import java.net.URL;

public class UrlFetch {
    public static URL vulnerable() throws Exception {
        String url = System.getenv("USER_URL");
        return new URL(url);
    }
}
