package com.example.backend.coins;

import static org.hamcrest.Matchers.closeTo;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import com.example.backend.news.NewsService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.ResponseCreator;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;

/** Prueba la API completa con un CoinGecko simulado y un reloj controlado. */
class CoinApiTests {

	private final TestClock clock = new TestClock();
	private MockRestServiceServer coinGecko;
	private MockRestServiceServer hashRates;
	private MockRestServiceServer asics;
	private MockRestServiceServer pools;
	private MockRestServiceServer google;
	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		RestClient.Builder builder = RestClient.builder();
		coinGecko = MockRestServiceServer.bindTo(builder).build();
		RestClient.Builder hashRateBuilder = RestClient.builder();
		hashRates = MockRestServiceServer.bindTo(hashRateBuilder).build();
		RestClient.Builder asicBuilder = RestClient.builder();
		asics = MockRestServiceServer.bindTo(asicBuilder).build();
		RestClient.Builder poolBuilder = RestClient.builder();
		pools = MockRestServiceServer.bindTo(poolBuilder).build();
		CoinService coins = new CoinService(builder, clock);
		RestClient.Builder newsBuilder = RestClient.builder();
		google = MockRestServiceServer.bindTo(newsBuilder).build();
		mvc = MockMvcBuilders
			.standaloneSetup(new CoinController(coins, new HashRateService(hashRateBuilder, clock),
					new AsicService(asicBuilder, clock), new GpuService(poolBuilder, coins, clock),
					new NewsService(newsBuilder, clock)))
			.build();
	}

	@Test
	void reutilizaLaListaHastaQueVence() throws Exception {
		expect("/coins/markets?", json("[1]"));
		expect("/coins/markets?", json("[2]"));

		expectBody("/api/coins", "[1]");
		expectBody("/api/coins", "[1]");
		clock.advance(CoinService.LIST_TTL);
		expectBody("/api/coins", "[2]");
		coinGecko.verify();
	}

	@Test
	void conLimiteDevuelveLosUltimosDatosYNoInsiste() throws Exception {
		expect("/coins/bitcoin?", json("{\"v\":1}"));
		expect("/coins/bitcoin?", withStatus(HttpStatus.TOO_MANY_REQUESTS));
		expect("/coins/bitcoin?", json("{\"v\":2}"));

		expectBody("/api/coins/bitcoin", "{\"v\":1}");
		clock.advance(CoinService.COIN_TTL);
		expectBody("/api/coins/bitcoin", "{\"v\":1}");
		expectBody("/api/coins/bitcoin", "{\"v\":1}");
		mvc.perform(get("/api/coins/ethereum"))
			.andExpect(status().isServiceUnavailable())
			.andExpect(header().string("Retry-After", "31"));
		clock.advance(CoinService.DEFAULT_COOLDOWN);
		expectBody("/api/coins/bitcoin", "{\"v\":2}");
		coinGecko.verify();
	}

	@Test
	void sinDatosPreviosUnFalloDa503() throws Exception {
		expect("/coins/markets?", withStatus(HttpStatus.BAD_GATEWAY));
		mvc.perform(get("/api/coins")).andExpect(status().isServiceUnavailable());
	}

	@Test
	void recuerdaLasMonedasInexistentes() throws Exception {
		expect("/coins/no-existe?", withStatus(HttpStatus.NOT_FOUND));
		mvc.perform(get("/api/coins/no-existe")).andExpect(status().isNotFound());
		mvc.perform(get("/api/coins/no-existe")).andExpect(status().isNotFound());
		coinGecko.verify();
	}

	@Test
	void rechazaIdsInvalidosSinConsultar() throws Exception {
		for (String id : new String[] { "markets", "list", "..x", "BTC", "a b" }) {
			mvc.perform(get("/api/coins/{id}", id)).andExpect(status().isNotFound());
		}
		coinGecko.verify();
	}

	@Test
	void guardaElGraficoDeCadaPeriodoPorSeparado() throws Exception {
		expect("/coins/bitcoin/market_chart?vs_currency=usd&days=7", json("{\"d\":7}"));
		expect("/coins/bitcoin/market_chart?vs_currency=usd&days=30", json("{\"d\":30}"));

		expectBody("/api/coins/bitcoin/chart", "{\"d\":7}");
		expectBody("/api/coins/bitcoin/chart?days=30", "{\"d\":30}");
		expectBody("/api/coins/bitcoin/chart?days=7", "{\"d\":7}");
		coinGecko.verify();
	}

	@Test
	void mineriaYTendenciasTienenSuPropiaRuta() throws Exception {
		expect("category=proof-of-work-pow", json("[1]"));
		expect("/search/trending", json("{\"coins\":[]}"));

		expectBody("/api/coins/mining", "[1]");
		expectBody("/api/coins/mining", "[1]");
		expectBody("/api/coins/trending", "{\"coins\":[]}");
		expectBody("/api/coins/trending", "{\"coins\":[]}");
		coinGecko.verify();
	}

	@Test
	void rechazaPeriodosNoAdmitidos() throws Exception {
		mvc.perform(get("/api/coins/bitcoin/chart?days=8")).andExpect(status().isBadRequest());
		mvc.perform(get("/api/coins/bitcoin/chart?days=max")).andExpect(status().isBadRequest());
		coinGecko.verify();
	}

	@Test
	void buscaIgnorandoMayusculasYEspacios() throws Exception {
		expect("/search?query=doge%26x", json("{\"coins\":[]}"));

		mvc.perform(get("/api/coins/search").param("q", " DOGE&x ")).andExpect(status().isOk());
		mvc.perform(get("/api/coins/search").param("q", "doge&x")).andExpect(status().isOk());
		coinGecko.verify();
	}

	@Test
	void rechazaBusquedasMuyCortasOLargas() throws Exception {
		for (String text : new String[] { "", " a ", "x".repeat(51) }) {
			mvc.perform(get("/api/coins/search").param("q", text)).andExpect(status().isBadRequest());
		}
		coinGecko.verify();
	}

	@Test
	void convierteLaTasaDeHashAHashesPorSegundo() throws Exception {
		hashRates.expect(ExpectedCount.once(), requestTo(containsString("assets=zec&metrics=HashRate")))
			.andRespond(json("""
					{"data":[{"asset":"zec","time":"2026-01-01T00:00:00.000000000Z","HashRate":"42.5"},
					{"asset":"zec","time":"2026-01-02T00:00:00.000000000Z"}],"next_page_token":"x"}"""));
		hashRates.expect(ExpectedCount.once(), requestTo(containsString("api.kaspa.org")))
			.andRespond(json("""
					[{"timestamp":1767315600000,"hashrate_kh":3,"bits":null},{"timestamp":1767229200000,"hashrate_kh":2}]"""));

		for (int i = 0; i < 2; i++) {
			mvc.perform(get("/api/coins/zcash/hashrate"))
				.andExpect(content().json("{\"source\":\"Coin Metrics\",\"points\":[[1767225600000,4.25E10]]}"));
		}
		mvc.perform(get("/api/coins/kaspa/hashrate"))
			.andExpect(content().json("{\"points\":[[1767225600000,2000.0],[1767312000000,3000.0]]}"));
		mvc.perform(get("/api/coins/tether/hashrate")).andExpect(status().isNotFound());
		hashRates.verify();
	}

	@Test
	void siFallaLaTasaDeHashConservaLaUltima() throws Exception {
		String url = "/api/coins/monero/hashrate";
		ResponseCreator ok = json("{\"data\":[{\"time\":\"2026-01-01T00:00:00Z\",\"HashRate\":\"5\"}]}");
		hashRates.expect(requestTo(containsString("assets=xmr"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		hashRates.expect(requestTo(containsString("assets=xmr"))).andRespond(ok);
		hashRates.expect(requestTo(containsString("assets=xmr"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));

		mvc.perform(get(url)).andExpect(status().isServiceUnavailable()).andExpect(header().string("Retry-After", "31"));
		mvc.perform(get(url)).andExpect(status().isOk());
		clock.advance(HashRateService.TTL);
		mvc.perform(get(url)).andExpect(status().isOk());
		mvc.perform(get(url)).andExpect(status().isOk());
		hashRates.verify();
	}

	@Test
	void calculaLosIngresosDeCadaAsicYConservaLosUltimos() throws Exception {
		String url = "/api/coins/mining/asics";
		// Zcash: los mineros cobran el 80% de lo emitido. Litecoin sin Dogecoin no alcanza para Scrypt.
		String body = """
				{"data":[
				{"asset":"zec","time":"2025-12-30T00:00:00Z","HashRate":"40","IssTotNtv":"1000","FeeTotNtv":"0","PriceUSD":"1"},
				{"asset":"zec","time":"2025-12-31T00:00:00Z","HashRate":"40","IssTotNtv":"1000","FeeTotNtv":"0","PriceUSD":"500"},
				{"asset":"zec","time":"2026-01-01T00:00:00Z","PriceUSD":"9"},
				{"asset":"ltc","time":"2025-12-31T00:00:00Z","HashRate":"2","IssTotNtv":"1","FeeTotNtv":"0","PriceUSD":"1"}]}""";
		asics.expect(requestTo(containsString("IssTotNtv"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		asics.expect(requestTo(containsString("IssTotNtv"))).andRespond(json(body));
		asics.expect(requestTo(containsString("IssTotNtv"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));

		mvc.perform(get(url)).andExpect(status().isServiceUnavailable());
		for (int i = 0; i < 2; i++) {
			mvc.perform(get(url))
				.andExpect(jsonPath("$.length()").value(4))
				.andExpect(jsonPath("$[0].name").value("Bitmain Antminer Z15 Pro"))
				.andExpect(jsonPath("$[0].coins[0]").value("ZEC"))
				.andExpect(jsonPath("$[0].revenue").value(closeTo(8.4, 1e-9)));
			clock.advance(AsicService.TTL);
		}
		asics.verify();
	}

	@Test
	void siFallaKaspaSoloFaltanSusEquipos() throws Exception {
		String url = "/api/coins/mining/asics";
		String body = """
				{"data":[
				{"asset":"dash","time":"2025-12-31T00:00:00Z","HashRate":"2","IssTotNtv":"1","FeeTotNtv":"0","PriceUSD":"1"},
				{"asset":"kas","time":"2025-12-30T00:00:00Z","PriceUSD":"9"},
				{"asset":"kas","time":"2025-12-31T00:00:00Z","PriceUSD":"0.5"}]}""";
		asics.expect(requestTo(containsString("IssTotNtv"))).andRespond(json(body));
		asics.expect(requestTo(containsString("info/blockreward"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		asics.expect(requestTo(containsString("IssTotNtv"))).andRespond(json(body));
		asics.expect(requestTo(containsString("info/blockreward"))).andRespond(json("{\"blockreward\":2}"));
		asics.expect(requestTo(containsString("info/hashrate"))).andRespond(json("{\"hashrate\":864000}"));

		mvc.perform(get(url)).andExpect(jsonPath("$[?(@.coins[0] != 'DASH')]").isEmpty());
		clock.advance(AsicService.TTL);
		// 2 monedas x 10 bloques x 86400 s / 864000 TH/s = 2 monedas por TH/s: 40 TH/s a 0,5 dólares dan 40.
		mvc.perform(get(url))
			.andExpect(jsonPath("$[?(@.name == 'Bitmain Antminer KS7')].revenue").value(contains(closeTo(40, 1e-9))));
		asics.verify();
	}

	@Test
	void calculaLosIngresosDeCadaPlacaConCadaMoneda() throws Exception {
		String url = "/api/coins/mining/gpus";
		// Conflux no tiene precio, así que no aparece. En Zano se ignoran los 60 s del pool.
		String body = """
				{"prl-1":{"netHashrate":1e20,"blockTime":194,"blockReward":1940},
				"zano-1":{"netHashrate":1e11,"blockTime":60,"blockReward":1},
				"cfx-1":{"netHashrate":1e11,"blockTime":0.5,"blockReward":1}}""";
		pools.expect(requestTo(containsString("woolypooly"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		pools.expect(requestTo(containsString("woolypooly"))).andRespond(json(body));
		pools.expect(requestTo(containsString("woolypooly"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		for (int i = 0; i < 2; i++) {
			expect("/simple/price?ids=pearl-2", json("{\"pearl-2\":{\"usd\":2},\"zano\":{\"usd\":3}}"));
		}

		mvc.perform(get(url)).andExpect(status().isServiceUnavailable());
		for (int i = 0; i < 2; i++) {
			mvc.perform(get(url))
				.andExpect(jsonPath("$[0].name").value("NVIDIA RTX 5090"))
				.andExpect(jsonPath("$[0].coins[0]").value("PRL"))
				.andExpect(jsonPath("$[0].revenue").value(closeTo(7.1712, 1e-9)))
				.andExpect(jsonPath("$[1].coins[0]").value("ZANO"))
				.andExpect(jsonPath("$[1].revenue").value(closeTo(2.16, 1e-9)))
				.andExpect(jsonPath("$[2].name").value("NVIDIA RTX 5080"));
			clock.advance(GpuService.TTL);
		}
		pools.verify();
		coinGecko.verify();
	}

	@Test
	void filtraLasNoticiasDeLaMoneda() throws Exception {
		expect("/coins/lighter?", json("{\"name\":\"Lighter\",\"symbol\":\"lit\"}"));
		StringBuilder items = new StringBuilder();
		for (String title : new String[] { "Sube LIGHTER hoy", "El token LIT avanza", "Bitcoin cae", "Lighters baratos", "Un pub lit",
				"1 LIT a BTC", "Precio de Lighter (LIT) hoy: cotización y gráfico" }) {
			items.append("<item><title>" + title + "</title><link>https://x</link>"
					+ "<pubDate>Tue, 29 Dec 2026 02:00:00 GMT</pubDate></item>");
		}
		google.expect(ExpectedCount.once(), requestTo(containsString("q=%22Lighter%22")))
			.andRespond(withSuccess("<rss>" + items + "</rss>", MediaType.APPLICATION_XML));

		for (int i = 0; i < 2; i++) {
			mvc.perform(get("/api/coins/lighter/news"))
				.andExpect(jsonPath("$.length()").value(2))
				.andExpect(jsonPath("$[0].title").value("Sube LIGHTER hoy"))
				.andExpect(jsonPath("$[1].title").value("El token LIT avanza"));
		}
		google.verify();
	}

	@Test
	void lasNoticiasDeUnaMonedaInexistenteDan404YSiGoogleFalla503() throws Exception {
		expect("/coins/nada?", withStatus(HttpStatus.NOT_FOUND));
		expect("/coins/monero?", json("{\"name\":\"Monero\",\"symbol\":\"xmr\"}"));
		google.expect(requestTo(containsString("Monero"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));

		mvc.perform(get("/api/coins/nada/news")).andExpect(status().isNotFound());
		mvc.perform(get("/api/coins/monero/news")).andExpect(status().isServiceUnavailable());
	}

	private void expect(String url, ResponseCreator response) {
		coinGecko.expect(ExpectedCount.once(), requestTo(containsString(url))).andRespond(response);
	}

	private static ResponseCreator json(String body) {
		return withSuccess(body, MediaType.APPLICATION_JSON);
	}

	private void expectBody(String url, String body) throws Exception {
		mvc.perform(get(url)).andExpect(status().isOk()).andExpect(content().string(body));
	}

	private static final class TestClock extends Clock {

		private Instant now = Instant.parse("2026-01-01T00:00:00Z");

		void advance(Duration duration) {
			now = now.plus(duration);
		}

		@Override
		public Instant instant() {
			return now;
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

	}

}
