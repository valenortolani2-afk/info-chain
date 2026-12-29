package com.example.backend.coins;

import java.time.Duration;

/** No hay datos guardados y CoinGecko no responde o alcanzamos su límite. */
class CoinsUnavailableException extends RuntimeException {

	private final Duration retryAfter;

	CoinsUnavailableException(Duration retryAfter, Throwable cause) {
		super(cause);
		this.retryAfter = retryAfter;
	}

	/** Segundos hasta que conviene reintentar, redondeados hacia arriba. */
	long retryAfterSeconds() {
		return retryAfter.toSeconds() + 1;
	}

}
