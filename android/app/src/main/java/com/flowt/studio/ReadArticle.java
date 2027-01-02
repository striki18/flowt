package com.flowt.studio;

import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "ReadArticle")
public class ReadArticle extends Plugin {
    private static final int MAX_BYTES = 1024 * 1024;
    private static final int TIMEOUT_MS = 8000;
    private static final Pattern CHARSET = Pattern.compile("charset=[\"']?([\\w.-]+)", Pattern.CASE_INSENSITIVE);

    @PluginMethod
    public void download(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("html", read(new URL(call.getString("url", ""))));
            call.resolve(result);
        } catch (ArticleException error) {
            call.reject(error.getMessage());
        } catch (IOException error) {
            call.reject("Could not reach this article. Check the link or paste the text.");
        }
    }

    private static String read(URL url) throws IOException {
        long deadline = SystemClock.elapsedRealtime() + TIMEOUT_MS;
        for (int redirects = 0; redirects <= 4; redirects++) {
            checkPublic(url);
            HttpURLConnection connection = (HttpURLConnection) url.openConnection();
            try {
                connection.setInstanceFollowRedirects(false);
                connection.setUseCaches(false);
                connection.setConnectTimeout(remaining(deadline));
                connection.setReadTimeout(remaining(deadline));
                connection.setRequestProperty("Accept", "text/html, application/xhtml+xml");
                int status = connection.getResponseCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    String next = connection.getHeaderField("Location");
                    if (next == null || next.trim().isEmpty()) throw new ArticleException("The article link has an invalid redirect.");
                    url = new URL(url, next);
                    continue;
                }
                if (status == 401 || status == 403 || status == 429 || status == 451) {
                    throw new ArticleException("This site limits access to the article. Paste the text instead.");
                }
                if (status < 200 || status >= 300) throw new ArticleException("This article is unavailable.");
                String type = connection.getContentType();
                String mime = type == null ? "" : type.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
                if ("application/pdf".equals(mime)) throw new ArticleException("Download this PDF and use Import file.");
                if (!"text/html".equals(mime) && !"application/xhtml+xml".equals(mime)) {
                    throw new ArticleException("This link does not contain a readable article.");
                }
                if (connection.getContentLengthLong() > MAX_BYTES) throw new ArticleException("This article is too large to import. Paste the text instead.");
                try (InputStream stream = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                    byte[] chunk = new byte[8192];
                    for (int count; (count = stream.read(chunk)) != -1;) {
                        remaining(deadline);
                        if (bytes.size() + count > MAX_BYTES) throw new ArticleException("This article is too large to import. Paste the text instead.");
                        bytes.write(chunk, 0, count);
                    }
                    Charset encoding = StandardCharsets.UTF_8;
                    Matcher declared = CHARSET.matcher(type);
                    if (declared.find()) {
                        try { encoding = Charset.forName(declared.group(1)); } catch (IllegalArgumentException ignored) {}
                    }
                    return new String(bytes.toByteArray(), encoding);
                }
            } finally {
                connection.disconnect();
            }
        }
        throw new ArticleException("This article redirects too many times.");
    }

    private static int remaining(long deadline) throws ArticleException {
        long time = deadline - SystemClock.elapsedRealtime();
        if (time <= 0) throw new ArticleException("The article took too long to open. Try again or paste the text.");
        return (int) time;
    }

    private static void checkPublic(URL url) throws IOException {
        String host = url.getHost();
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getUserInfo() != null
            || (url.getPort() != -1 && url.getPort() != 443)
            || !host.matches("(?i)[a-z0-9.-]+\\.[a-z][a-z0-9-]+")) {
            throw new ArticleException("Use a public HTTPS article link.");
        }
        for (InetAddress address : InetAddress.getAllByName(host)) {
            byte[] bytes = address.getAddress();
            boolean privateV6 = bytes.length == 16 && (bytes[0] & 0xfe) == 0xfc;
            boolean carrierNat = bytes.length == 4 && (bytes[0] & 0xff) == 100 && (bytes[1] & 0xc0) == 64;
            if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                || address.isSiteLocalAddress() || address.isMulticastAddress() || privateV6 || carrierNat) {
                throw new ArticleException("Use a public HTTPS article link.");
            }
        }
    }

    private static class ArticleException extends IOException {
        ArticleException(String message) { super(message); }
    }
}
