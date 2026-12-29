package com.example.backend.news;

import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class NewsController {

	private final NewsService service;

	NewsController(NewsService service) {
		this.service = service;
	}

	@GetMapping("/api/news")
	ResponseEntity<List<NewsService.News>> latest() {
		return service.latest()
			.map(ResponseEntity::ok)
			.orElseGet(() -> ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
				.header(HttpHeaders.RETRY_AFTER, Long.toString(NewsService.RETRY_AFTER_FAILURE.toSeconds()))
				.build());
	}

}
