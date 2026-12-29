package com.example.backend.coins;

import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
class CoinConfig {

	@Bean
CoinService coinService(@Value("${coingecko.api-key:}") String apiKey) {
    RestClient.Builder builder = httpBuilder();
    if (!apiKey.isBlank()) {
        builder.defaultHeader("x-cg-demo-api-key", apiKey);
    }
    return new CoinService(builder, Clock.systemUTC());
}

	@Bean
	HashRateService hashRateService() {
		return new HashRateService(httpBuilder(), Clock.systemUTC());
	}

	@Bean
	AsicService asicService() {
		return new AsicService(httpBuilder(), Clock.systemUTC());
	}

	@Bean
	GpuService gpuService(CoinService prices) {
		return new GpuService(httpBuilder(), prices, Clock.systemUTC());
	}

	private static RestClient.Builder httpBuilder() {
		HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
		JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
		factory.setReadTimeout(Duration.ofSeconds(10));
		return RestClient.builder().requestFactory(factory);
	}

}

