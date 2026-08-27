import java.sql.Statement;

public class SqlInjection {
    public static boolean vulnerable(Statement statement) throws Exception {
        String query = System.getenv("USER_QUERY");
        return statement.executeQuery(query) != null;
    }
}
