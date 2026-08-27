import java.sql.Statement;

public class SqlInjection {
    public static boolean fixed(Statement statement) throws Exception {
        return statement.executeQuery("SELECT 1") != null;
    }
}
