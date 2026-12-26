package com.example.remoteportal.config;

import com.example.remoteportal.service.ClientAccountStore;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.*;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class AdminSignInTest {
  /** Spring Security clears the password on the account it just signed in, so each sign-in needs its own copy. */
  @Test void adminCanSignInMoreThanOnce() {
    var encoder=new BCryptPasswordEncoder(4);
    var provider=new DaoAuthenticationProvider(new SecurityConfig().users("boss","correct",encoder,mock(ClientAccountStore.class)));
    provider.setPasswordEncoder(encoder);
    var manager=new ProviderManager(provider);
    for(int attempt=1;attempt<=3;attempt++){
      var signedIn=assertDoesNotThrow(()->manager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated("Boss","correct")),"sign-in "+attempt);
      assertTrue(signedIn.getAuthorities().stream().anyMatch(a->"ROLE_ADMIN".equals(a.getAuthority())));
      assertThrows(BadCredentialsException.class,()->manager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated("boss","wrong")));
    }
  }
}
