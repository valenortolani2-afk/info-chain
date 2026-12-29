package com.example.backend.coins;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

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
	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		RestClient.Builder builder = RestClient.builder();
		coinGecko = MockRestServiceServer.bindTo(builder).build();
		mvc = MockMvcBuilders.standaloneSetup(new CoinController(new CoinService(builder, clock))).build();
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
