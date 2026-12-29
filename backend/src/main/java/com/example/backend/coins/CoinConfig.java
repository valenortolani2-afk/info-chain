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
    HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
    factory.setReadTimeout(Duration.ofSeconds(10));
    RestClient.Builder builder = RestClient.builder().requestFactory(factory);
    if (!apiKey.isBlank()) {
        builder.defaultHeader("x-cg-demo-api-key", apiKey);
    }
    return new CoinService(builder, Clock.systemUTC());
}

}

