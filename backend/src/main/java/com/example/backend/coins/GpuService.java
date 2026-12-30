package com.example.backend.coins;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cuánto ingresa por día cada placa de video, antes de pagar la electricidad, con cada
 * moneda que puede minar. El estado de las redes lo da el pool WoolyPooly y los precios,
 * CoinGecko.
 */
public class GpuService {

	static final Duration TTL = Duration.ofMinutes(10);
	static final Duration RETRY_AFTER_FAILURE = Duration.ofSeconds(30);

	private static final String URL = "https://api.woolypooly.com/api/stats";
	private static final double SECONDS_PER_DAY = 86400;

	/**
	 * blockSeconds es cada cuánto sale un bloque minado. No se usa el del pool porque en
	 * Zano da 60 s contando los bloques de staking, que no cobran los mineros.
	 */
	private enum Coin {

		/** En CoinGecko, "pearl" es otra moneda: la que se mina es "pearl-2". */
		PRL("prl-1", "pearl-2", "Pearl", "TH/s", 1e12, 194),
		ZANO("zano-1", "zano", "ProgPowZ", "MH/s", 1e6, 120),
		CFX("cfx-1", "conflux-token", "Octopus", "MH/s", 1e6, 0.5);

		private final String poolId;
		private final String priceId;
		private final String algorithm;
		private final String unitName;
		private final double unit;
		private final double blockSeconds;

		Coin(String poolId, String priceId, String algorithm, String unitName, double unit, double blockSeconds) {
			this.poolId = poolId;
			this.priceId = priceId;
			this.algorithm = algorithm;
			this.unitName = unitName;
			this.unit = unit;
			this.blockSeconds = blockSeconds;
		}

	}

	private record Rate(Coin coin, double hashRate, int watts) {
	}

	private record Card(String name, List<Rate> rates) {
	}

	private static Card card(String name, Rate... rates) {
		return new Card(name, List.of(rates));
	}

	private static Rate prl(double hashRate, int watts) {
		return new Rate(Coin.PRL, hashRate, watts);
	}

	private static Rate zano(double hashRate, int watts) {
		return new Rate(Coin.ZANO, hashRate, watts);
	}

	private static Rate cfx(double hashRate, int watts) {
		return new Rate(Coin.CFX, hashRate, watts);
	}

	/** Valores habituales con la placa ajustada para minar. Para sumar una al ranking, basta con agregarla aquí. */
	private static final List<Card> CARDS = List.of(
			card("NVIDIA RTX 5090", prl(415, 560), zano(100, 480), cfx(175, 400)),
			card("NVIDIA RTX 5080", prl(210, 200), zano(61, 280), cfx(122, 240)),
			card("NVIDIA RTX 5070 Ti", prl(175, 180), zano(46, 220), cfx(88, 180)),
			card("NVIDIA RTX 5070", prl(120, 130), zano(41, 180), cfx(85, 170)),
			card("NVIDIA RTX 5060 Ti", prl(90, 100), zano(32, 150), cfx(57, 110)),
			card("NVIDIA RTX 5060", prl(65.1, 80), zano(22, 120)),
			card("NVIDIA RTX 4090", prl(320, 340), zano(64, 330), cfx(120, 280)),
			card("NVIDIA RTX 4080 Super", prl(200, 210), zano(47, 260), cfx(95, 250)),
			card("NVIDIA RTX 4080", prl(190, 200), zano(45, 260), cfx(92, 260)),
			card("NVIDIA RTX 4070 Ti Super", prl(165, 190), zano(42, 250), cfx(83, 220)),
			card("NVIDIA RTX 4070 Ti", prl(150, 180), zano(32, 190), cfx(67, 190)),
			card("NVIDIA RTX 4070 Super", prl(140, 170), zano(32, 190), cfx(67, 180)),
			card("NVIDIA RTX 4070", prl(115, 120), zano(31, 190), cfx(62, 160)),
			card("NVIDIA RTX 4060 Ti", prl(85, 90), zano(18, 110), cfx(38, 110)),
			card("NVIDIA RTX 4060", prl(60, 80), zano(16, 100)),
			card("NVIDIA RTX 3090 Ti", prl(130, 230), zano(49, 360), cfx(122, 380)),
			card("NVIDIA RTX 3090", prl(125, 200), zano(46, 330), cfx(100, 300)),
			card("NVIDIA RTX 3080 Ti", prl(120, 220), zano(40, 300), cfx(100, 310)),
			card("NVIDIA RTX 3080 12GB", prl(100, 170), zano(38, 250), cfx(95, 320)),
			card("NVIDIA RTX 3080", prl(100, 170), zano(38.9, 250), cfx(93, 300)),
			card("NVIDIA RTX 3070 Ti", prl(76, 140), zano(34.5, 210)),
			card("NVIDIA RTX 3070", prl(69, 120), zano(27.4, 180)),
			card("NVIDIA RTX 3060 Ti", prl(59, 110), zano(26, 190)),
			card("NVIDIA RTX 3060", prl(41, 70), zano(21.5, 140), cfx(42, 140)),
			card("NVIDIA RTX 3050", prl(22, 60)),
			card("NVIDIA RTX 2080 Ti", prl(90, 220), zano(31.5, 220), cfx(79, 220)),
			card("NVIDIA RTX 2080 Super", prl(70, 190), zano(23, 148)),
			card("NVIDIA RTX 2080", prl(65, 170), zano(26.5, 190)),
			card("NVIDIA RTX 2070 Super", prl(60, 150), zano(19.3, 139)),
			card("NVIDIA RTX 2070", prl(51, 140), zano(21, 150)),
			card("NVIDIA RTX 2060 Super", prl(38, 90), zano(15.9, 124)),
			card("NVIDIA RTX 2060", prl(37, 90), zano(18, 130)),
			card("NVIDIA GTX 1660 Ti", zano(13.3, 90)),
			card("NVIDIA GTX 1660 Super", zano(11.3, 100)),
			card("NVIDIA GTX 1660", zano(10.7, 90)),
			card("NVIDIA GTX 1080 Ti", zano(21.5, 200)),
			card("NVIDIA GTX 1080", zano(16.9, 160)),
			card("NVIDIA GTX 1070 Ti", zano(15, 130)),
			card("NVIDIA GTX 1070", zano(14.5, 130)),
			card("NVIDIA GTX 1060 6GB", zano(9, 90)),
			card("AMD RX 9070 XT", prl(145, 320), cfx(79, 230)),
			card("AMD RX 9070", prl(105, 250), cfx(79, 230)),
			card("AMD RX 9060 XT", prl(61, 169)),
			card("AMD RX 7900 XTX", prl(48, 240), zano(56, 320), cfx(111, 310)),
			card("AMD RX 7900 XT", prl(41, 240), zano(46, 290), cfx(81, 250)),
			card("AMD RX 7800 XT", prl(30, 220), zano(35, 240), cfx(67, 220)),
			card("AMD RX 7700 XT", prl(26.9, 143), zano(26.6, 172), cfx(51.1, 152)),
			card("AMD RX 7600", prl(15.9, 84), zano(12.1, 83)),
			card("AMD RX 6950 XT", prl(26, 240), zano(35, 220), cfx(66, 200)),
			card("AMD RX 6900 XT", prl(25, 240), zano(33, 220), cfx(65, 200)),
			card("AMD RX 6800 XT", prl(24, 220), zano(32, 220), cfx(66, 180)),
			card("AMD RX 6800", prl(21, 210), zano(26, 180), cfx(65, 190)),
			card("AMD RX 6750 XT", prl(17, 160), zano(22, 180), cfx(46, 150)),
			card("AMD RX 6700 XT", prl(16, 150), zano(19, 140), cfx(45, 150)),
			card("AMD RX 6650 XT", prl(12, 140), zano(16, 130)),
			card("AMD RX 6600 XT", prl(11, 130), zano(16, 130)),
			card("AMD RX 6600", prl(8, 110), zano(14, 110)),
			card("AMD RX 5700 XT", zano(12.5, 150)),
			card("AMD RX 5700", zano(12, 150)),
			card("AMD RX 5600 XT", zano(11, 130)),
			card("AMD Radeon VII", zano(27, 250)),
			card("AMD RX Vega 64", zano(17.5, 270)),
			card("AMD RX Vega 56", zano(15.5, 250)),
			card("AMD RX 580 8GB", zano(9.4, 140)),
			card("AMD RX 570 8GB", zano(7.8, 130)));

	private static final Logger log = LoggerFactory.getLogger(GpuService.class);

	private final RestClient client;
	private final CoinService prices;
	private final Clock clock;
	private final JsonMapper json = new JsonMapper();

	/** Monedas por día que cobra cada hash por segundo. */
	private Map<Coin, Double> coinsPerHash;
	private Instant expiresAt = Instant.MIN;

	public GpuService(RestClient.Builder builder, CoinService prices, Clock clock) {
		this.client = builder.build();
		this.prices = prices;
		this.clock = clock;
	}

	/** Una entrada por cada placa y moneda: cuál conviene depende del costo de la electricidad. */
	public List<Miner> gpus() {
		Map<Coin, Double> network = network();
		JsonNode usd = json
			.readTree(prices.prices(Arrays.stream(Coin.values()).map(c -> c.priceId).collect(Collectors.joining(","))));
		List<Miner> result = new ArrayList<>();
		for (Card card : CARDS) {
			for (Rate rate : card.rates()) {
				Coin coin = rate.coin();
				double price = usd.path(coin.priceId).path("usd").asDouble(0);
				// Sin datos de una moneda no se puede calcular: mejor omitirla que mostrarla mal.
				if (price > 0 && network.containsKey(coin)) {
					result.add(new Miner(card.name(), coin.algorithm, List.of(coin.name()), rate.hashRate(),
							coin.unitName, rate.watts(), rate.hashRate() * coin.unit * network.get(coin) * price));
				}
			}
		}
		if (result.isEmpty()) {
			throw new CoinsUnavailableException(RETRY_AFTER_FAILURE, null);
		}
		return result;
	}

	private synchronized Map<Coin, Double> network() {
		if (!clock.instant().isBefore(expiresAt)) {
			try {
				coinsPerHash = load();
				expiresAt = clock.instant().plus(TTL);
			}
			catch (RestClientException ex) {
				log.warn("Falló la consulta de las redes que se minan con GPU: {}", ex.getMessage());
				if (coinsPerHash == null) {
					throw new CoinsUnavailableException(RETRY_AFTER_FAILURE, ex);
				}
				// Seguimos con los últimos datos y esperamos un poco antes de insistir.
				expiresAt = clock.instant().plus(RETRY_AFTER_FAILURE);
			}
		}
		return coinsPerHash;
	}

	private Map<Coin, Double> load() {
		JsonNode pools = client.get().uri(URL).retrieve().body(JsonNode.class);
		if (pools == null) {
			throw new RestClientException("respuesta vacía");
		}
		Map<Coin, Double> result = new EnumMap<>(Coin.class);
		for (Coin coin : Coin.values()) {
			JsonNode pool = pools.path(coin.poolId);
			double hashRate = pool.path("netHashrate").asDouble(0);
			double reward = pool.path("blockReward").asDouble(0);
			if (hashRate > 0 && reward > 0) {
				result.put(coin, reward * SECONDS_PER_DAY / coin.blockSeconds / hashRate);
			}
		}
		if (result.isEmpty()) {
			throw new RestClientException("respuesta sin datos");
		}
		return result;
	}

}
