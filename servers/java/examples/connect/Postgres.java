package examples.connect;

import javax.sql.DataSource;
import org.postgresql.ds.PGSimpleDataSource;

public final class Postgres {
    // 예: jdbc:postgresql://localhost/shop?user=app&password=비밀번호
    // 요청마다 새로 연결한다. 앱에 연결 풀이 있으면 그 DataSource 를 그대로 쓴다
    public static DataSource open(String url) {
        var source = new PGSimpleDataSource();
        source.setUrl(url);
        return source;
    }
}
