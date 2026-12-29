package com.example.backend.news;

import java.io.ByteArrayInputStream;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;
import java.util.regex.Pattern;

import javax.xml.parsers.DocumentBuilderFactory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

/** Titulares sobre criptomonedas del canal RSS de Google Noticias. */
public class NewsService {

	static final Duration TTL = Duration.ofMinutes(15);
	public static final Duration RETRY_AFTER_FAILURE = Duration.ofSeconds(60);
	static final int MAX_NEWS = 20;
	static final int MAX_FEEDS = 200;

	private static final String URL = "https://news.google.com/rss/search?q={query}&hl=es-419&gl=AR&ceid=AR:es-419";
	private static final String QUERY = "criptomonedas when:3d";
	/** De una sola moneda hay menos noticias, por eso abarca más días. */
	private static final String COIN_QUERY = "\"%s\" (criptomoneda OR criptomonedas OR cripto OR token) when:30d";

	/** Páginas de cotización que Google mezcla con las noticias: "1 LIT a BTC", "Precio de X hoy: gráfico...". */
	private static final Pattern QUOTE_PAGE = Pattern.compile("^[\\d.,]+ \\S+ a .*|^precio .*(gráfico|tasa|tipo de cambio).*",
			Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

	private static final Logger log = LoggerFactory.getLogger(NewsService.class);

	public record News(String title, String source, String link, Instant publishedAt) {
	}

	private final RestClient client;
	private final Clock clock;

	private static final class Feed {

		private List<News> news;
		private Instant nextRequest = Instant.MIN;

	}

	/** Una entrada por búsqueda; descarta la menos usada al llegar al máximo. */
	private final Map<String, Feed> feeds = new LinkedHashMap<>(16, 0.75f, true) {
		@Override
		protected boolean removeEldestEntry(Map.Entry<String, Feed> eldest) {
			return size() > MAX_FEEDS;
		}
	};

	public NewsService(RestClient.Builder builder, Clock clock) {
		this.client = builder.build();
		this.clock = clock;
	}

	/** Vacío si Google no responde y todavía no hay noticias guardadas. */
	public Optional<List<News>> latest() {
		return get(QUERY, title -> true);
	}

	/** Solo las noticias cuyo titular nombra a la moneda. Vacío en el mismo caso que {@link #latest()}. */
	public Optional<List<News>> about(String name, String symbol) {
		Predicate<String> mentions = mentions(name, symbol);
		return get(COIN_QUERY.formatted(name.replace('"', ' ')),
				title -> mentions.test(title) && !QUOTE_PAGE.matcher(title).matches());
	}

	/** El símbolo va en mayúsculas exactas: "LIT" es la moneda, "lit" puede ser cualquier cosa. */
	private static Predicate<String> mentions(String name, String symbol) {
		Predicate<String> byName = wholeWord(name, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
		return symbol.length() < 3 ? byName : byName.or(wholeWord(symbol.toUpperCase(Locale.ROOT), 0));
	}

	private static Predicate<String> wholeWord(String word, int flags) {
		return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(word) + "(?![\\p{L}\\p{N}])", flags).asPredicate();
	}

	private Optional<List<News>> get(String query, Predicate<String> titleFilter) {
		Feed feed;
		synchronized (feeds) {
			feed = feeds.computeIfAbsent(query, k -> new Feed());
		}
		synchronized (feed) {
			if (!clock.instant().isBefore(feed.nextRequest)) {
				try {
					feed.news = parse(client.get().uri(URL, query).retrieve().body(byte[].class), titleFilter);
					feed.nextRequest = clock.instant().plus(TTL);
				}
				catch (Exception ex) {
					log.warn("Falló la consulta a Google Noticias ({}): {}", query, ex.getMessage());
					feed.nextRequest = clock.instant().plus(RETRY_AFTER_FAILURE);
				}
			}
			return Optional.ofNullable(feed.news);
		}
	}

	private static List<News> parse(byte[] xml, Predicate<String> titleFilter) throws Exception {
		if (xml == null) {
			throw new IllegalStateException("respuesta vacía");
		}
		DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
		// El XML viene de afuera: sin DOCTYPE no puede cargar archivos ni otras direcciones.
		factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
		NodeList items = factory.newDocumentBuilder()
			.parse(new ByteArrayInputStream(xml))
			.getElementsByTagName("item");

		// Google las ordena por relevancia: tomamos las primeras y las mostramos por fecha.
		List<News> news = new ArrayList<>();
		for (int i = 0; i < items.getLength() && news.size() < MAX_NEWS; i++) {
			Element item = (Element) items.item(i);
			String source = text(item, "source");
			String title = text(item, "title");
			String link = text(item, "link");
			Instant date = date(text(item, "pubDate"));
			if (title.isEmpty() || date == null || !link.startsWith("https://")) {
				continue;
			}
			// El titular termina en " - Medio", que ya mostramos aparte.
			String suffix = " - " + source;
			if (!source.isEmpty() && title.endsWith(suffix)) {
				title = title.substring(0, title.length() - suffix.length());
			}
			if (titleFilter.test(title)) {
				news.add(new News(title, source, link, date));
			}
		}
		news.sort(Comparator.comparing(News::publishedAt).reversed());
		return List.copyOf(news);
	}

	private static String text(Element item, String tag) {
		NodeList nodes = item.getElementsByTagName(tag);
		return nodes.getLength() == 0 ? "" : nodes.item(0).getTextContent().strip();
	}

	private static Instant date(String text) {
		try {
			return ZonedDateTime.parse(text, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
		}
		catch (DateTimeException ex) {
			return null;
		}
	}

}
