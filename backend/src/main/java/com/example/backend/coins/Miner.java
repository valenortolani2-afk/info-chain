package com.example.backend.coins;

import java.util.List;

/** Un equipo minando unas monedas. revenue: dólares por día, sin descontar la electricidad. */
public record Miner(String name, String algorithm, List<String> coins, double hashRate, String hashRateUnit, int watts,
		double revenue) {
}
