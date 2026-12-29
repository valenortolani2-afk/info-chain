package com.example.backend.news;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;

class NewsApiTests {

	private MockRestServiceServer google;
	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		RestClient.Builder builder = RestClient.builder();
		google = MockRestServiceServer.bindTo(builder).build();
		mvc = MockMvcBuilders.standaloneSetup(new NewsController(new NewsService(builder, Clock.systemUTC()))).build();
	}

	@Test
	void ordenaPorFechaYDescartaEnlacesInseguros() throws Exception {
		respond("<rss><channel>" + item("Vieja - A - Medio", "https://x/1", "Mon, 28 Dec 2026 08:00:00 GMT")
				+ item("Nueva &amp; buena - Medio", "https://x/2", "Tue, 29 Dec 2026 02:00:00 GMT")
				+ item("Mala - Medio", "javascript:alert(1)", "Tue, 29 Dec 2026 02:00:00 GMT") + "</channel></rss>");

		for (int i = 0; i < 2; i++) {
			mvc.perform(get("/api/news"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(2))
				.andExpect(jsonPath("$[0].title").value("Nueva & buena"))
				.andExpect(jsonPath("$[0].source").value("Medio"))
				.andExpect(jsonPath("$[0].publishedAt").value("2026-12-29T02:00:00Z"))
				.andExpect(jsonPath("$[1].title").value("Vieja - A"));
		}
		google.verify();
	}

	@Test
	void siGoogleFallaDa503YNoInsiste() throws Exception {
		google.expect(requestTo(containsString("news.google.com"))).andRespond(withStatus(HttpStatus.BAD_GATEWAY));

		for (int i = 0; i < 2; i++) {
			mvc.perform(get("/api/news"))
				.andExpect(status().isServiceUnavailable())
				.andExpect(header().string("Retry-After", "60"));
		}
		google.verify();
	}

	@Test
	void rechazaXmlConDoctype() throws Exception {
		respond("<!DOCTYPE rss [<!ENTITY x \"y\">]><rss/>");
		mvc.perform(get("/api/news")).andExpect(status().isServiceUnavailable());
	}

	private void respond(String xml) {
		google.expect(requestTo(containsString("news.google.com"))).andRespond(withSuccess(xml, MediaType.APPLICATION_XML));
	}

	private static String item(String title, String link, String date) {
		return "<item><title>" + title + "</title><link>" + link + "</link><pubDate>" + date
				+ "</pubDate><source url=\"https://m\">Medio</source></item>";
	}

}
