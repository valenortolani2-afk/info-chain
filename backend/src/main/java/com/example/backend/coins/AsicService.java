package com.example.backend.coins;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Cuánto ingresa por día cada ASIC, antes de pagar la electricidad. Se calcula con
 * datos de Coin Metrics: lo que cobran los mineros de la red en un día, repartido
 * según la tasa de hash que aporta el equipo.
 */
public class AsicService {

	/** Los datos son diarios, no hace falta consultarlos más seguido. */
	static final Duration TTL = Duration.ofHours(1);
	static final Duration RETRY_AFTER_FAILURE = Duration.ofSeconds(30);

	/** Una semana: la tasa de hash estimada varía mucho de un día a otro. */
	private static final String URL = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
			+ "?assets=btc,ltc,doge,zec,xmr,dash&metrics=HashRate,IssTotNtv,FeeTotNtv,PriceUSD"
			+ "&frequency=1d&limit_per_asset=7&page_size=100";

	/**
	 * unit convierte la tasa de hash de Coin Metrics a hashes por segundo. minerShare es
	 * la parte de las monedas emitidas que cobran los mineros: en Zcash el resto va a
	 * fondos de desarrollo, y en Dash a masternodes y a la tesorería.
	 */
	private record Asset(double unit, double minerShare) {
	}

	private static final Map<String, Asset> ASSETS = Map.of(
			"btc", new Asset(1e12, 1),
			"ltc", new Asset(1e12, 1),
			"doge", new Asset(1e12, 1),
			"zec", new Asset(1e9, 0.8),
			"xmr", new Asset(1, 1),
			"dash", new Asset(1e9, 0.25));

	/** Los equipos Scrypt minan Litecoin y Dogecoin a la vez, y cobran las dos. */
	private enum Algorithm {

		SHA256("SHA-256", "TH/s", 1e12, "btc"),
		SCRYPT("Scrypt", "GH/s", 1e9, "ltc", "doge"),
		EQUIHASH("Equihash", "kSol/s", 1e3, "zec"),
		RANDOMX("RandomX", "kH/s", 1e3, "xmr"),
		X11("X11", "GH/s", 1e9, "dash");

		private final String label;
		private final String unitName;
		private final double unit;
		private final List<String> assets;

		Algorithm(String label, String unitName, double unit, String... assets) {
			this.label = label;
			this.unitName = unitName;
			this.unit = unit;
			this.assets = List.of(assets);
		}

	}

	private record Model(String name, Algorithm algorithm, double hashRate, int watts) {
	}

	/** Tasa de hash y consumo nominales. Para sumar un equipo al ranking, basta con agregarlo aquí. */
	private static final List<Model> MODELS = List.of(
			new Model("Bitmain Antminer S23 XP Hyd", Algorithm.SHA256, 600, 5340),
			new Model("Bitmain Antminer S23 Hyd", Algorithm.SHA256, 580, 5510),
			new Model("Bitmain Antminer S23 Hyd 3U", Algorithm.SHA256, 1160, 11020),
			new Model("Bitmain Antminer S23e Hyd 2U", Algorithm.SHA256, 865, 8650),
			new Model("Bitmain Antminer S23", Algorithm.SHA256, 318, 3500),
			new Model("Bitmain Antminer S21 XP Hyd", Algorithm.SHA256, 473, 5676),
			new Model("Bitmain Antminer S21 XP", Algorithm.SHA256, 270, 3645),
			new Model("Bitmain Antminer S21 Pro", Algorithm.SHA256, 234, 3510),
			new Model("Bitdeer Sealminer A4 Ultra Hydro", Algorithm.SHA256, 886, 8373),
			new Model("Bitdeer Sealminer A4 Pro Air", Algorithm.SHA256, 336, 3662),
			new Model("MicroBT Whatsminer M70S+", Algorithm.SHA256, 244, 3140),
			new Model("Bitdeer Sealminer DL1 Hydro", Algorithm.SCRYPT, 52.5, 7850),
			new Model("Bitdeer Sealminer DL1 Air", Algorithm.SCRYPT, 25, 3725),
			new Model("Bitmain Antminer L11 Hyd 2U", Algorithm.SCRYPT, 35, 5775),
			new Model("Bitmain Antminer L11 Pro", Algorithm.SCRYPT, 21, 3610),
			new Model("Bitmain Antminer L9", Algorithm.SCRYPT, 17, 3570),
			new Model("ElphaPex DG2+", Algorithm.SCRYPT, 20.5, 3900),
			new Model("Bitmain Antminer Z15 Pro", Algorithm.EQUIHASH, 840, 2780),
			new Model("Bitmain Antminer Z15k", Algorithm.EQUIHASH, 565, 2672),
			new Model("Bitmain Antminer Z15", Algorithm.EQUIHASH, 420, 1510),
			new Model("Bitmain Antminer X9", Algorithm.RANDOMX, 1000, 2472),
			new Model("Bitmain Antminer X5", Algorithm.RANDOMX, 212, 1350),
			new Model("Bitmain Antminer D9", Algorithm.X11, 1770, 2839));

	private static final Logger log = LoggerFactory.getLogger(AsicService.class);

	private record Response(List<Point> data) {
	}

	private record Point(String asset, Instant time, @JsonProperty("HashRate") Double hashRate,
			@JsonProperty("IssTotNtv") Double issued, @JsonProperty("FeeTotNtv") Double fees,
			@JsonProperty("PriceUSD") Double price) {

		private boolean complete() {
			return hashRate != null && hashRate > 0 && issued != null && fees != null && price != null;
		}

	}

	private final RestClient client;
	private final Clock clock;
	private List<Miner> asics;
	private Instant expiresAt = Instant.MIN;

	public AsicService(RestClient.Builder builder, Clock clock) {
		this.client = builder.build();
		this.clock = clock;
	}

	public synchronized List<Miner> asics() {
		if (!clock.instant().isBefore(expiresAt)) {
			try {
				asics = load();
				expiresAt = clock.instant().plus(TTL);
			}
			catch (RestClientException ex) {
				log.warn("Falló la consulta de la rentabilidad de los ASIC: {}", ex.getMessage());
				if (asics == null) {
					throw new CoinsUnavailableException(RETRY_AFTER_FAILURE, ex);
				}
				// Seguimos con los últimos datos y esperamos un poco antes de insistir.
				expiresAt = clock.instant().plus(RETRY_AFTER_FAILURE);
			}
		}
		return asics;
	}

	private List<Miner> load() {
		Response response = client.get().uri(URL).retrieve().body(Response.class);
		if (response == null || response.data() == null) {
			throw new RestClientException("respuesta vacía");
		}
		Map<String, Double> revenue = new HashMap<>();
		ASSETS.forEach((code, asset) -> {
			List<Point> points = response.data().stream().filter(p -> code.equals(p.asset()) && p.complete()).toList();
			if (!points.isEmpty()) {
				revenue.put(code, revenuePerHash(asset, points));
			}
		});
		List<Miner> result = new ArrayList<>();
		for (Model model : MODELS) {
			Algorithm algorithm = model.algorithm();
			// Sin datos de una moneda no se puede calcular: mejor omitir el equipo que mostrarlo mal.
			if (revenue.keySet().containsAll(algorithm.assets)) {
				double perHash = algorithm.assets.stream().mapToDouble(revenue::get).sum();
				result.add(new Miner(model.name(), algorithm.label,
						algorithm.assets.stream().map(String::toUpperCase).toList(), model.hashRate(),
						algorithm.unitName, model.watts(), model.hashRate() * algorithm.unit * perHash));
			}
		}
		if (result.isEmpty()) {
			throw new RestClientException("respuesta sin datos");
		}
		return result;
	}

	/** Dólares por día por cada hash por segundo: media de la semana al último precio. */
	private static double revenuePerHash(Asset asset, List<Point> points) {
		double coins = points.stream()
			.mapToDouble(p -> (p.issued() * asset.minerShare() + p.fees()) / (p.hashRate() * asset.unit()))
			.average()
			.orElseThrow();
		// Coin Metrics devuelve los días del más antiguo al más reciente.
		return coins * points.getLast().price();
	}

}
