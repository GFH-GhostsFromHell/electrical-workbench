package com.example.remoteportal.web;

import com.example.remoteportal.service.TorontoWeatherService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** The weather behind the sign-in screen of the website and the apps. */
@RestController
public class TorontoWeatherResource {
    private final TorontoWeatherService weather;
    public TorontoWeatherResource(TorontoWeatherService weather) { this.weather = weather; }

    @GetMapping("/api/public/weather")
    public ResponseEntity<TorontoWeatherService.Weather> now() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic()).body(weather.current());
    }
}
