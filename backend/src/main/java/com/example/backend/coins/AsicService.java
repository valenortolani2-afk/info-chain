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
			+ "?assets=btc,ltc,doge,zec,xmr,dash,etc,kas&metrics=HashRate,IssTotNtv,FeeTotNtv,PriceUSD"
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
			"dash", new Asset(1e9, 0.25),
			"etc", new Asset(1e12, 1));

	/** Coin Metrics solo tiene el precio de Kaspa: la recompensa y la tasa de hash las da su propia red. */
	private static final String KASPA = "kas";
	private static final String KASPA_URL = "https://api.kaspa.org/info/";
	private static final int KASPA_BLOCKS_PER_SECOND = 10;

	/** Los equipos Scrypt minan Litecoin y Dogecoin a la vez, y cobran las dos. */
	private enum Algorithm {

		SHA256("SHA-256", "TH/s", 1e12, "btc"),
		SCRYPT("Scrypt", "GH/s", 1e9, "ltc", "doge"),
		EQUIHASH("Equihash", "kSol/s", 1e3, "zec"),
		RANDOMX("RandomX", "kH/s", 1e3, "xmr"),
		X11("X11", "GH/s", 1e9, "dash"),
		KHEAVYHASH("kHeavyHash", "TH/s", 1e12, "kas"),
		ETCHASH("Etchash", "GH/s", 1e9, "etc");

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
			new Model("Bitmain Antminer S23 Immersion", Algorithm.SHA256, 442, 5300),
			new Model("Bitmain Antminer S23", Algorithm.SHA256, 318, 3500),
			new Model("Bitmain Antminer S21 XP+ Hyd", Algorithm.SHA256, 500, 5500),
			new Model("Bitmain Antminer S21 XP Hyd", Algorithm.SHA256, 473, 5676),
			new Model("Bitmain Antminer S21 XP Immersion", Algorithm.SHA256, 300, 4050),
			new Model("Bitmain Antminer S21 XP", Algorithm.SHA256, 270, 3645),
			new Model("Bitmain Antminer S21 Pro", Algorithm.SHA256, 234, 3510),
			new Model("Bitmain Antminer S21+ Hyd", Algorithm.SHA256, 319, 4785),
			new Model("Bitmain Antminer S21+", Algorithm.SHA256, 216, 3564),
			new Model("Bitmain Antminer S21 Hyd", Algorithm.SHA256, 335, 5360),
			new Model("Bitmain Antminer S21", Algorithm.SHA256, 200, 3500),
			new Model("Bitmain Antminer T21", Algorithm.SHA256, 190, 3610),
			new Model("Bitmain Antminer S19 XP Hyd", Algorithm.SHA256, 257, 5350),
			new Model("Bitmain Antminer S19 XP", Algorithm.SHA256, 140, 3010),
			new Model("Bitmain Antminer S19k Pro", Algorithm.SHA256, 120, 2760),
			new Model("Bitmain Antminer S19j Pro+", Algorithm.SHA256, 122, 3355),
			new Model("Bitmain Antminer S19j Pro", Algorithm.SHA256, 104, 3068),
			new Model("Bitmain Antminer S19 Pro", Algorithm.SHA256, 110, 3250),
			new Model("Bitmain Antminer S19", Algorithm.SHA256, 95, 3250),
			new Model("Bitmain Antminer T19", Algorithm.SHA256, 84, 3150),
			new Model("Bitdeer Sealminer A4 Ultra Hydro", Algorithm.SHA256, 886, 8373),
			new Model("Bitdeer Sealminer A4 Pro Hydro", Algorithm.SHA256, 680, 7412),
			new Model("Bitdeer Sealminer A4 Pro Air", Algorithm.SHA256, 336, 3662),
			new Model("Bitdeer Sealminer A3 Pro Hydro", Algorithm.SHA256, 660, 8250),
			new Model("Bitdeer Sealminer A3 Pro Air", Algorithm.SHA256, 290, 3625),
			new Model("Bitdeer Sealminer A2 Pro Air", Algorithm.SHA256, 255, 3790),
			new Model("MicroBT Whatsminer M79S", Algorithm.SHA256, 1350, 20000),
			new Model("MicroBT Whatsminer M76S+", Algorithm.SHA256, 390, 5200),
			new Model("MicroBT Whatsminer M73S+", Algorithm.SHA256, 540, 7200),
			new Model("MicroBT Whatsminer M70S+", Algorithm.SHA256, 244, 3140),
			new Model("MicroBT Whatsminer M70S", Algorithm.SHA256, 250, 3375),
			new Model("MicroBT Whatsminer M66S++", Algorithm.SHA256, 356, 5518),
			new Model("MicroBT Whatsminer M66S", Algorithm.SHA256, 298, 5513),
			new Model("MicroBT Whatsminer M63S++", Algorithm.SHA256, 464, 7200),
			new Model("MicroBT Whatsminer M63S", Algorithm.SHA256, 390, 7250),
			new Model("MicroBT Whatsminer M60S++", Algorithm.SHA256, 226, 3600),
			new Model("MicroBT Whatsminer M60S+", Algorithm.SHA256, 200, 3600),
			new Model("MicroBT Whatsminer M60S", Algorithm.SHA256, 170, 3150),
			new Model("MicroBT Whatsminer M50S", Algorithm.SHA256, 126, 3276),
			new Model("MicroBT Whatsminer M30S++", Algorithm.SHA256, 110, 3410),
			new Model("MicroBT Whatsminer M30S", Algorithm.SHA256, 88, 3344),
			new Model("Canaan Avalon A16XP", Algorithm.SHA256, 300, 3850),
			new Model("Canaan Avalon A16", Algorithm.SHA256, 282, 3900),
			new Model("Canaan Avalon A15 Pro", Algorithm.SHA256, 218, 3662),
			new Model("Canaan Avalon A1466", Algorithm.SHA256, 150, 3230),
			new Model("Canaan Avalon A1366", Algorithm.SHA256, 130, 3250),
			new Model("Canaan Avalon A1246", Algorithm.SHA256, 90, 3420),
			new Model("Canaan Avalon Q", Algorithm.SHA256, 90, 1675),
			new Model("Canaan Avalon Mini 3", Algorithm.SHA256, 37.5, 800),
			new Model("Canaan Avalon Nano 3S", Algorithm.SHA256, 6, 140),
			new Model("NerdQaxe++", Algorithm.SHA256, 4.8, 76),
			new Model("Bitaxe Gamma", Algorithm.SHA256, 1.2, 17),
			new Model("Bitdeer Sealminer DL1 Hydro", Algorithm.SCRYPT, 52.5, 7850),
			new Model("Bitdeer Sealminer DL1 Air", Algorithm.SCRYPT, 25, 3725),
			new Model("Bitmain Antminer L11 Hyd 2U", Algorithm.SCRYPT, 35, 5775),
			new Model("Bitmain Antminer L11 Pro", Algorithm.SCRYPT, 21, 3610),
			new Model("Bitmain Antminer L11", Algorithm.SCRYPT, 20, 3680),
			new Model("Bitmain Antminer L9", Algorithm.SCRYPT, 17, 3570),
			new Model("Bitmain Antminer L7", Algorithm.SCRYPT, 9.5, 3425),
			new Model("ElphaPex DG2+", Algorithm.SCRYPT, 20.5, 3900),
			new Model("ElphaPex DG2", Algorithm.SCRYPT, 18, 3960),
			new Model("ElphaPex DG1+", Algorithm.SCRYPT, 14.4, 3950),
			new Model("ElphaPex DG1", Algorithm.SCRYPT, 11, 3420),
			new Model("VolcMiner D1 Pro", Algorithm.SCRYPT, 20, 3700),
			new Model("VolcMiner D1", Algorithm.SCRYPT, 18.5, 3900),
			new Model("Fluminer L3", Algorithm.SCRYPT, 9.5, 1700),
			new Model("Goldshell Mini-DOGE III Plus", Algorithm.SCRYPT, 0.81, 500),
			new Model("Bitmain Antminer Z15 Pro", Algorithm.EQUIHASH, 840, 2780),
			new Model("Bitmain Antminer Z15k", Algorithm.EQUIHASH, 565, 2672),
			new Model("Bitmain Antminer Z15", Algorithm.EQUIHASH, 420, 1510),
			new Model("Bitmain Antminer Z11", Algorithm.EQUIHASH, 135, 1418),
			new Model("Bitmain Antminer X9", Algorithm.RANDOMX, 1000, 2472),
			new Model("Bitmain Antminer X5", Algorithm.RANDOMX, 212, 1350),
			new Model("Bitmain Antminer D9", Algorithm.X11, 1770, 2839),
			new Model("Bitmain Antminer D7", Algorithm.X11, 1286, 3148),
			new Model("Bitmain Antminer KS7", Algorithm.KHEAVYHASH, 40, 3080),
			new Model("Bitmain Antminer KS5 Pro", Algorithm.KHEAVYHASH, 21, 3150),
			new Model("Bitmain Antminer KS5", Algorithm.KHEAVYHASH, 20, 3000),
			new Model("Bitmain Antminer KS3", Algorithm.KHEAVYHASH, 8.3, 3200),
			new Model("IceRiver KS7", Algorithm.KHEAVYHASH, 30, 3500),
			new Model("IceRiver KS7 Lite", Algorithm.KHEAVYHASH, 4.2, 500),
			new Model("IceRiver KS5M", Algorithm.KHEAVYHASH, 15, 3400),
			new Model("IceRiver KS5L", Algorithm.KHEAVYHASH, 12, 3400),
			new Model("IceRiver KS3", Algorithm.KHEAVYHASH, 8, 3200),
			new Model("IceRiver KS2", Algorithm.KHEAVYHASH, 2, 1200),
			new Model("IceRiver KS0 Ultra", Algorithm.KHEAVYHASH, 0.4, 100),
			new Model("Goldshell E-KA1M", Algorithm.KHEAVYHASH, 5.5, 1800),
			new Model("Bitmain Antminer E11", Algorithm.ETCHASH, 9, 2340),
			new Model("Bitmain Antminer E9 Pro", Algorithm.ETCHASH, 3.68, 2200),
			new Model("Bitmain Antminer E9", Algorithm.ETCHASH, 2.4, 1920),
			new Model("Jasminer X44-P", Algorithm.ETCHASH, 23.4, 2550),
			new Model("Jasminer X16-P", Algorithm.ETCHASH, 5.8, 1900),
			new Model("Jasminer X16-Q Pro", Algorithm.ETCHASH, 2.05, 520),
			new Model("Jasminer X16-Q", Algorithm.ETCHASH, 1.95, 620),
			new Model("Jasminer X4-Q", Algorithm.ETCHASH, 1.04, 480));

	private static final Logger log = LoggerFactory.getLogger(AsicService.class);

	private record KaspaReward(double blockreward) {
	}

	/** En terahashes por segundo. */
	private record KaspaHashRate(double hashrate) {
	}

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
		response.data()
			.stream()
			.filter(p -> KASPA.equals(p.asset()) && p.price() != null)
			.reduce((first, last) -> last)
			.ifPresent(p -> addKaspa(revenue, p.price()));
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

	/** Si la API de Kaspa falla, solo faltan sus equipos. */
	private void addKaspa(Map<String, Double> revenue, double price) {
		try {
			KaspaReward reward = client.get().uri(KASPA_URL + "blockreward").retrieve().body(KaspaReward.class);
			KaspaHashRate network = client.get().uri(KASPA_URL + "hashrate").retrieve().body(KaspaHashRate.class);
			if (reward != null && network != null && reward.blockreward() > 0 && network.hashrate() > 0) {
				double coinsPerDay = reward.blockreward() * KASPA_BLOCKS_PER_SECOND * Duration.ofDays(1).toSeconds();
				revenue.put(KASPA, coinsPerDay / (network.hashrate() * 1e12) * price);
			}
		}
		catch (RestClientException ex) {
			log.warn("Falló la consulta de Kaspa: {}", ex.getMessage());
		}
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
