package examples.connect;

import javax.sql.DataSource;
import org.sqlite.SQLiteDataSource;

public final class Sqlite {
    // 예: jdbc:sqlite:shop.db
    public static DataSource open(String url) {
        var source = new SQLiteDataSource();
        source.setUrl(url);
        return source;
    }
}
