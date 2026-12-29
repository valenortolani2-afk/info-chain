package com.example.backend.coins;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Consulta CoinGecko y guarda cada respuesta un tiempo, para que todos los
 * visitantes compartan las mismas peticiones. Si CoinGecko falla, devuelve los
 * últimos datos que tenga.
 */
public class CoinService {

	/**
	 * CoinGecko gratis admite muy pocas consultas por minuto. Si la lista se pide más
	 * seguido, agota el límite y no se puede cargar la información de cada moneda.
	 */
	static final Duration LIST_TTL = Duration.ofSeconds(60);
	static final Duration MINING_TTL = Duration.ofMinutes(5);
	static final Duration TRENDING_TTL = Duration.ofMinutes(10);
	static final Duration COIN_TTL = Duration.ofMinutes(2);
	static final Duration SEARCH_TTL = Duration.ofHours(1);
	/** Periodos del gráfico, en días, y cuánto se guarda cada uno. */
	static final Map<Integer, Duration> CHART_TTL = Map.of(
			1, Duration.ofMinutes(5),
			7, Duration.ofMinutes(15),
			30, Duration.ofMinutes(30),
			365, Duration.ofHours(6));
	static final Duration RETRY_AFTER_FAILURE = Duration.ofSeconds(10);
	static final Duration DEFAULT_COOLDOWN = Duration.ofSeconds(30);
	static final int MAX_ENTRIES = 500;

	private static final String BASE_URL = "https://api.coingecko.com/api/v3";
	private static final String LIST_PATH = "/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&page=1&sparkline=false";
	private static final String MINING_PATH = LIST_PATH + "&category=proof-of-work-pow";
	private static final String TRENDING_PATH = "/search/trending";
	private static final String COIN_PATH = "/coins/{id}?tickers=false&community_data=false&developer_data=false";

	private static final String PRICES_PATH = "/simple/price?ids={ids}&vs_currencies=usd";
	private static final String SEARCH_PATH = "/search?query={query}";
	private static final String CHART_PATH = "/coins/{id}/market_chart?vs_currency=usd&days={days}";

	private static final Logger log = LoggerFactory.getLogger(CoinService.class);

	private final RestClient client;
	private final Clock clock;

	/** Descarta la entrada menos usada al llegar al máximo. */
	private final Map<String, Entry> cache = new LinkedHashMap<>(16, 0.75f, true) {
		@Override
		protected boolean removeEldestEntry(Map.Entry<String, Entry> eldest) {
			return size() > MAX_ENTRIES;
		}
	};

	/** Hasta este momento no se llama a CoinGecko, porque avisó que superamos el límite. */
	private volatile Instant blockedUntil = Instant.MIN;

	public CoinService(RestClient.Builder builder, Clock clock) {
		this.client = builder.baseUrl(BASE_URL).build();
		this.clock = clock;
	}

	public byte[] topCoins() {
		return get("list", LIST_TTL, LIST_PATH);
	}

	/** Las monedas de prueba de trabajo (minables) con mayor capitalización. */
	public byte[] miningCoins() {
		return get("mining", MINING_TTL, MINING_PATH);
	}

	/** Las monedas más buscadas en CoinGecko en las últimas 24 horas. */
	public byte[] trending() {
		return get("trending", TRENDING_TTL, TRENDING_PATH);
	}

	public byte[] coin(String id) {
		return get("coin:" + id, COIN_TTL, COIN_PATH, id);
	}

	/** Solo el precio en dólares de varias monedas. ids: separados por comas. */
	public byte[] prices(String ids) {
		return get("prices:" + ids, MINING_TTL, PRICES_PATH, ids);
	}

	public byte[] search(String query) {
		return get("search:" + query, SEARCH_TTL, SEARCH_PATH, query);
	}

	public byte[] chart(String id, int days) {
		return get("chart:" + days + ":" + id, CHART_TTL.get(days), CHART_PATH, id, days);
	}

	private byte[] get(String key, Duration ttl, String path, Object... variables) {
		Entry entry;
		synchronized (cache) {
			entry = cache.computeIfAbsent(key, k -> new Entry());
		}
		// Bloqueo por moneda: si llegan varios visitantes a la vez, solo uno consulta.
		synchronized (entry) {
			if (clock.instant().isBefore(entry.expiresAt)) {
				return entry.bodyOrNotFound();
			}
			if (clock.instant().isBefore(blockedUntil)) {
				return entry.staleOrUnavailable(Duration.between(clock.instant(), blockedUntil), null);
			}
			try {
				entry.body = client.get().uri(path, variables).retrieve().body(byte[].class);
			}
			catch (HttpClientErrorException.NotFound ex) {
				entry.body = null;
			}
			catch (HttpClientErrorException.TooManyRequests ex) {
				Duration cooldown = cooldown(ex.getResponseHeaders());
				blockedUntil = clock.instant().plus(cooldown);
				log.warn("Límite de CoinGecko alcanzado, espero {} s", cooldown.toSeconds());
				return entry.staleOrUnavailable(cooldown, ex);
			}
			catch (RestClientException ex) {
				log.warn("Falló la consulta a CoinGecko ({}): {}", key, ex.getMessage());
				return entry.staleOrUnavailable(RETRY_AFTER_FAILURE, ex);
			}
			entry.expiresAt = clock.instant().plus(ttl);
			return entry.bodyOrNotFound();
		}
	}

	private static Duration cooldown(HttpHeaders headers) {
		String value = headers == null ? null : headers.getFirst(HttpHeaders.RETRY_AFTER);
		if (value != null && value.matches("\\d{1,3}")) {
			return Duration.ofSeconds(Math.max(1, Long.parseLong(value)));
		}
		return DEFAULT_COOLDOWN;
	}

	private static final class Entry {

		/** Es null si todavía no hay datos o si la moneda no existe. */
		private byte[] body;
		private Instant expiresAt = Instant.MIN;

		private byte[] bodyOrNotFound() {
			if (body == null) {
				throw new CoinNotFoundException();
			}
			return body;
		}

		private byte[] staleOrUnavailable(Duration retryAfter, Throwable cause) {
			if (body == null) {
				throw new CoinsUnavailableException(retryAfter, cause);
			}
			return body;
		}

	}

}
