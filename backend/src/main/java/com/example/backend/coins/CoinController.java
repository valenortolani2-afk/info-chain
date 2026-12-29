package com.example.backend.coins;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import com.example.backend.news.NewsService;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/coins")
class CoinController {

	/** Formato de los id de CoinGecko. "markets" y "list" son otras rutas de su API. */
	private static final Pattern COIN_ID = Pattern.compile("(?!(?:markets|list)$)[a-z0-9_-][a-z0-9._-]{0,99}");

	private final CoinService service;
	private final HashRateService hashRates;
	private final AsicService asics;
	private final GpuService gpus;
	private final NewsService news;
	private final JsonMapper json = new JsonMapper();

	CoinController(CoinService service, HashRateService hashRates, AsicService asics, GpuService gpus,
			NewsService news) {
		this.service = service;
		this.hashRates = hashRates;
		this.asics = asics;
		this.gpus = gpus;
		this.news = news;
	}

	@GetMapping
	ResponseEntity<byte[]> list() {
		return json(service.topCoins());
	}

	@GetMapping("/mining")
	ResponseEntity<byte[]> mining() {
		return json(service.miningCoins());
	}

	@GetMapping("/mining/asics")
	List<Miner> asics() {
		return asics.asics();
	}

	@GetMapping("/mining/gpus")
	List<Miner> gpus() {
		return gpus.gpus();
	}

	@GetMapping("/trending")
	ResponseEntity<byte[]> trending() {
		return json(service.trending());
	}

	@GetMapping("/search")
	ResponseEntity<byte[]> search(@RequestParam("q") String text) {
		String query = text.strip().toLowerCase(Locale.ROOT);
		if (query.length() < 2 || query.length() > 50) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La búsqueda debe tener entre 2 y 50 caracteres");
		}
		return json(service.search(query));
	}

	@GetMapping("/{id}")
	ResponseEntity<byte[]> coin(@PathVariable String id) {
		checkId(id);
		return json(service.coin(id));
	}

	@GetMapping("/{id}/chart")
	ResponseEntity<byte[]> chart(@PathVariable String id, @RequestParam(defaultValue = "7") int days) {
		checkId(id);
		if (!CoinService.CHART_TTL.containsKey(days)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Periodo no admitido");
		}
		return json(service.chart(id, days));
	}

	@GetMapping("/{id}/hashrate")
	HashRateService.History hashRate(@PathVariable String id) {
		return hashRates.history(id);
	}

	/** Se busca con el nombre que da CoinGecko, no con texto libre del visitante. */
	@GetMapping("/{id}/news")
	List<NewsService.News> news(@PathVariable String id) {
		checkId(id);
		JsonNode coin = json.readTree(service.coin(id));
		return news.about(coin.path("name").asString(), coin.path("symbol").asString())
			.orElseThrow(() -> new CoinsUnavailableException(NewsService.RETRY_AFTER_FAILURE, null));
	}

	@ExceptionHandler
	ResponseEntity<Void> unavailable(CoinsUnavailableException ex) {
		return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
			.header(HttpHeaders.RETRY_AFTER, Long.toString(ex.retryAfterSeconds()))
			.build();
	}

	private static void checkId(String id) {
		if (!COIN_ID.matcher(id).matches()) {
			throw new CoinNotFoundException();
		}
	}

	private static ResponseEntity<byte[]> json(byte[] body) {
		return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(body);
	}

}
