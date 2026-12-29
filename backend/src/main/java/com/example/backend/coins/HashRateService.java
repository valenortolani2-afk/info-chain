package com.example.backend.coins;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Historial diario de la tasa de hash de cada red. CoinGecko no tiene este dato:
 * lo da Coin Metrics (API gratuita) y, para Kaspa, la API de su propia red.
 */
public class HashRateService {

	/** Los datos son diarios, no hace falta consultarlos más seguido. */
	static final Duration TTL = Duration.ofHours(1);
	static final Duration RETRY_AFTER_FAILURE = Duration.ofSeconds(30);

	private static final String COIN_METRICS_URL = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
			+ "?assets={asset}&metrics=HashRate&frequency=1d&page_size=10000";
	private static final String KASPA_URL = "https://api.kaspa.org/info/hashrate/history?resolution=1d";
	private static final String KASPA = "kaspa";

	/** Coin Metrics usa una unidad distinta para cada moneda: unit la convierte a hashes por segundo. */
	private record Asset(String code, double unit) {
	}

	private static final Map<String, Asset> ASSETS = Map.of(
			"bitcoin", new Asset("btc", 1e12),
			"bitcoin-cash", new Asset("bch", 1e12),
			"litecoin", new Asset("ltc", 1e12),
			"dogecoin", new Asset("doge", 1e12),
			"ethereum-classic", new Asset("etc", 1e12),
			"dash", new Asset("dash", 1e9),
			"zcash", new Asset("zec", 1e9),
			"monero", new Asset("xmr", 1));

	private static final Logger log = LoggerFactory.getLogger(HashRateService.class);

	/** points: pares [fecha en milisegundos, hashes por segundo], del más antiguo al más reciente. */
	public record History(String source, List<List<Number>> points) {
	}

	private record CoinMetricsResponse(List<CoinMetricsPoint> data) {
	}

	private record CoinMetricsPoint(Instant time, @JsonProperty("HashRate") Double hashRate) {
	}

	private record KaspaPoint(long timestamp, @JsonProperty("hashrate_kh") double hashRateKh) {
	}

	private static final class Entry {

		private History history;
		private Instant expiresAt = Instant.MIN;

	}

	private final RestClient client;
	private final Clock clock;
	private final Map<String, Entry> cache = new ConcurrentHashMap<>();

	public HashRateService(RestClient.Builder builder, Clock clock) {
		this.client = builder.build();
		this.clock = clock;
	}

	public History history(String id) {
		if (!id.equals(KASPA) && !ASSETS.containsKey(id)) {
			throw new CoinNotFoundException();
		}
		Entry entry = cache.computeIfAbsent(id, k -> new Entry());
		synchronized (entry) {
			if (!clock.instant().isBefore(entry.expiresAt)) {
				try {
					entry.history = id.equals(KASPA) ? kaspa() : coinMetrics(ASSETS.get(id));
					entry.expiresAt = clock.instant().plus(TTL);
				}
				catch (RestClientException ex) {
					log.warn("Falló la consulta de la tasa de hash ({}): {}", id, ex.getMessage());
					if (entry.history == null) {
						throw new CoinsUnavailableException(RETRY_AFTER_FAILURE, ex);
					}
					// Seguimos con los últimos datos y esperamos un poco antes de insistir.
					entry.expiresAt = clock.instant().plus(RETRY_AFTER_FAILURE);
				}
			}
			return entry.history;
		}
	}

	private History coinMetrics(Asset asset) {
		CoinMetricsResponse response = client.get()
			.uri(COIN_METRICS_URL, asset.code())
			.retrieve()
			.body(CoinMetricsResponse.class);
		if (response == null || response.data() == null) {
			throw new RestClientException("respuesta vacía");
		}
		return new History("Coin Metrics",
				response.data()
					.stream()
					.filter(point -> point.hashRate() != null)
					.map(point -> point(point.time(), point.hashRate() * asset.unit()))
					.toList());
	}

	private History kaspa() {
		KaspaPoint[] points = client.get().uri(KASPA_URL).retrieve().body(KaspaPoint[].class);
		if (points == null) {
			throw new RestClientException("respuesta vacía");
		}
		return new History("api.kaspa.org",
				Arrays.stream(points)
					.sorted(Comparator.comparingLong(KaspaPoint::timestamp))
					.map(point -> point(Instant.ofEpochMilli(point.timestamp()).truncatedTo(ChronoUnit.DAYS),
							point.hashRateKh() * 1e3))
					.toList());
	}

	private static List<Number> point(Instant day, double hashRate) {
		return List.of(day.toEpochMilli(), hashRate);
	}

}
