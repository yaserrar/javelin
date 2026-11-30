import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'spring',
  slug: 'jwt-resource-server',
  title: 'JWT and the resource server',
  summary: 'Protect a Spring Boot API with bearer JWTs: the OAuth2 resource server starter, validation against an identity provider\'s JWK set or a self-issued HS256 key with NimbusJwtDecoder and NimbusJwtEncoder, mapping claims to authorities, reading the token in controllers, and the expiry and refresh trade-offs.',
  level: 'advanced',
  minutes: 15,
  objectives: [
    'Configure `oauth2ResourceServer().jwt()` to validate tokens from an identity provider by `issuer-uri` or `jwk-set-uri`',
    'Issue and validate your own HS256 tokens with `NimbusJwtEncoder` and `NimbusJwtDecoder`, including issuer and expiry checks',
    'Map a `roles` claim to `ROLE_` authorities with `JwtAuthenticationConverter`',
    'Read the current token with `@AuthenticationPrincipal Jwt` and explain the 401 responses a resource server sends',
    'Choose token lifetimes and a refresh strategy, and say what a JWT cannot do (revocation)',
  ],
  prerequisites: ['spring/security-architecture', 'spring/authentication-and-passwords'],
  sections: [
    {
      id: 'resource-server',
      title: 'What a resource server is',
      blocks: [
        {
          type: 'p',
          text: 'In OAuth2 vocabulary, an **authorization server** issues tokens (Keycloak, Auth0, Okta, Entra ID, or your own login endpoint) and a **resource server** is an API that accepts them. TaskFlow\'s API is a resource server: each request carries `Authorization: Bearer <jwt>`, and the API checks the signature and the claims without calling anyone. A **JWT** is three base64url parts, `header.payload.signature`; the payload holds claims such as `sub` (who), `iss` (issued by), `exp` (expires at) and whatever you add, like `roles`.',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    implementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server'
    testImplementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server-test'
}`,
          caption: 'Boot 4\'s modular starter (it was `spring-boot-starter-oauth2-resource-server` in Boot 3). It brings Spring Security, `spring-security-oauth2-jose` and the Nimbus JOSE + JWT library.',
        },
        {
          type: 'compare',
          title: 'Validating bearer tokens',
          left: {
            label: 'NestJS + passport-jwt',
            lang: 'ts',
            code: `@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get('JWT_SECRET'),
      issuer: 'https://api.taskflow.ma',
      ignoreExpiration: false,
    });
  }

  validate(payload: { sub: string; roles: string[] }) {
    return { email: payload.sub, roles: payload.roles }; // becomes req.user
  }
}`,
          },
          right: {
            label: 'Spring Security',
            lang: 'java',
            verify: 'spring',
            file: 'SecurityConfig.java',
            code: `package com.taskflow.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                .requestMatchers(HttpMethod.DELETE, "/api/projects/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())
            .oauth2ResourceServer(oauth -> oauth
                .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())));
        return http.build();
    }

    static JwtAuthenticationConverter jwtAuthenticationConverter() {
        var authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName("roles");   // read "roles": ["ADMIN"]
        authorities.setAuthorityPrefix("ROLE_");        // → ROLE_ADMIN, so hasRole works
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }
}`,
          },
          note: '`BearerTokenAuthenticationFilter` extracts the token, a `JwtDecoder` checks it, the converter turns it into a `JwtAuthenticationToken`. Where the decoder\'s keys come from is the next two sections.',
        },
      ],
    },
    {
      id: 'external-issuer',
      title: 'Tokens from an identity provider',
      blocks: [
        {
          type: 'p',
          text: 'When tokens come from Keycloak or Auth0, configuration is usually two properties. With `issuer-uri`, Spring Security reads the provider\'s metadata (`/.well-known/openid-configuration`), finds its **JWK set** (the public keys, as JSON), validates signatures with them and checks that `iss` matches. The discovery runs on the first request with a token, so the API still starts if the provider is down.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://auth.taskflow.ma/realms/taskflow
          # optional: skip discovery and name the keys directly
          jwk-set-uri: https://auth.taskflow.ma/realms/taskflow/protocol/openid-connect/certs
          audiences: taskflow-api              # reject tokens issued for another API
          # Boot can also configure the authorities mapping without code:
          authorities-claim-name: roles
          authority-prefix: ROLE_
          principal-claim-name: preferred_username`,
          caption: 'Each one is a property of `OAuth2ResourceServerProperties.Jwt` in Boot 4.2 (there are a few more, such as `jws-algorithms` and `public-key-location`). Use either these mapping properties or your own `JwtAuthenticationConverter`, not both.',
        },
        {
          type: 'p',
          text: 'Signatures are **asymmetric** here (RS256 or ES256): the provider signs with a private key, and any number of APIs verify with the public key. Keys rotate without redeploying the API, because the JWK set is fetched by key id (`kid`) and cached. This is the setup to prefer as soon as more than one service validates tokens, or when a company already has an identity provider.',
        },
        {
          type: 'callout',
          kind: 'tip',
          text: 'Even with `jwk-set-uri`, keep `issuer-uri`: it is what enables the `iss` check. Without it, a token signed by the same provider for a different realm or tenant could be accepted. Set `audiences` too when the provider issues tokens for several APIs.',
        },
      ],
    },
    {
      id: 'self-issued',
      title: 'Self-issued tokens with a secret key',
      blocks: [
        {
          type: 'p',
          text: 'A single API that logs users in itself (the login endpoint from [Authentication and passwords](/spring/authentication-and-passwords/#login-endpoint)) can sign its own tokens with **HS256**, an HMAC with a shared secret. Boot has no property for a secret key, so declare the `JwtEncoder` and `JwtDecoder` beans yourself. Both Nimbus classes have builders: `NimbusJwtEncoder.withSecretKey(...)` is new in Spring Security 7.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'JwtConfig.java',
          code: `package com.taskflow.security;

import java.util.Base64;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

@Configuration
public class JwtConfig {

    static final String ISSUER = "https://api.taskflow.ma";

    private final SecretKey key;

    JwtConfig(@Value("\${taskflow.jwt.secret}") String base64Secret) {   // from an env variable
        byte[] bytes = Base64.getDecoder().decode(base64Secret);
        if (bytes.length < 32) {
            throw new IllegalStateException("taskflow.jwt.secret must be at least 256 bits");
        }
        this.key = new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder() {
        return NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    JwtDecoder jwtDecoder() {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(ISSUER));  // exp, nbf, iss
        return decoder;
    }
}`,
          highlight: [23, 34, 39, 40, 41, 42],
          caption: 'Generate the secret with `openssl rand -base64 32` and inject it as `TASKFLOW_JWT_SECRET`. Never commit it; see [Configuration and profiles](/spring/configuration-and-profiles/).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TokenService.java',
          code: `package com.taskflow.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

@Service
public class TokenService {

    public record AccessToken(String accessToken, String tokenType, long expiresIn) {}

    static final Duration TTL = Duration.ofMinutes(15);

    private final JwtEncoder encoder;
    private final Clock clock;

    TokenService(JwtEncoder encoder, Clock clock) {
        this.encoder = encoder;
        this.clock = clock;
    }

    public AccessToken issue(Authentication authenticated) {
        Instant now = clock.instant();
        var roles = authenticated.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("ROLE_"))     // skip FACTOR_PASSWORD
                .map(authority -> authority.substring("ROLE_".length()))
                .toList();
        var claims = JwtClaimsSet.builder()
                .issuer(JwtConfig.ISSUER)
                .subject(authenticated.getName())
                .issuedAt(now)
                .expiresAt(now.plus(TTL))
                .claim("roles", roles)
                .build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        String jwt = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new AccessToken(jwt, "Bearer", TTL.toSeconds());
    }
}`,
          output: `POST /api/auth/login → 200
{"accessToken":"eyJraWQiOiJWTUN3...","tokenType":"Bearer","expiresIn":900}

decoded payload:
{"iss":"https://api.taskflow.ma","sub":"amal@taskflow.ma","exp":1795905955,"iat":1795905055,"roles":["MEMBER"]}`,
          caption: 'A JWT is signed, not encrypted: anyone can base64-decode the payload. Put ids and roles in it, never personal data or secrets. The `Clock` is a bean so tests can fix the time.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'A weak or shared secret is the whole security',
          text: 'With HS256, whoever knows the secret can mint an admin token. Use at least 256 random bits, keep it out of the repository and logs, and don\'t give it to other services: if a second service needs to *verify* tokens, switch to an RSA or EC key pair (`NimbusJwtEncoder.withKeyPair(publicKey, privateKey)`) and share only the public key.',
        },
      ],
    },
    {
      id: 'claims-and-principal',
      title: 'Claims, authorities and the principal',
      blocks: [
        {
          type: 'p',
          text: 'By default, `JwtAuthenticationConverter` maps the `scope` (or `scp`) claim to authorities prefixed `SCOPE_`: a token with `"scope": "tasks:read tasks:write"` gets `SCOPE_tasks:read` and `SCOPE_tasks:write`, and the principal name is `sub`. That fits OAuth2 scopes from an identity provider. TaskFlow\'s own tokens carry `roles` instead, which is why the converter in `SecurityConfig` reads `roles` with the `ROLE_` prefix.',
        },
        {
          type: 'table',
          head: ['Token claims', 'Default converter', 'Converter with `roles` + `ROLE_`'],
          rows: [
            ['`"scope": "tasks:read tasks:write"`', '`SCOPE_tasks:read`, `SCOPE_tasks:write`', 'none from `scope`'],
            ['`"roles": ["ADMIN"]`', 'none from `roles`', '`ROLE_ADMIN`'],
            ['always added in Security 7', '`FACTOR_BEARER`', '`FACTOR_BEARER`'],
          ],
          caption: 'Checked on Spring Security 7.2. Forgetting the custom converter is the usual reason `hasRole(\'ADMIN\')` denies a token that clearly contains `ADMIN`.',
        },
        {
          type: 'p',
          text: 'In a controller, `@AuthenticationPrincipal Jwt jwt` injects the decoded token; a `JwtAuthenticationToken` parameter gives you the token plus the authorities. Both replace NestJS\'s `req.user` or a custom `@CurrentUser()` decorator.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'MeController.java',
          code: `package com.taskflow.security;

import java.time.Instant;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
class MeController {

    record Me(String email, List<String> roles, Instant expiresAt) {}

    @GetMapping
    Me me(@AuthenticationPrincipal Jwt jwt) {
        return new Me(jwt.getSubject(), jwt.getClaimAsStringList("roles"), jwt.getExpiresAt());
    }

    @GetMapping("/authorities")
    List<String> authorities(JwtAuthenticationToken authentication) {
        return authentication.getAuthorities().stream().map(a -> a.getAuthority()).sorted().toList();
    }
}`,
          output: `GET /api/me   Authorization: Bearer <Amal's token>
200 {"email":"amal@taskflow.ma","roles":["MEMBER"],"expiresAt":"2026-11-28T22:45:55Z"}`,
        },
      ],
    },
    {
      id: 'failures',
      title: 'What a resource server answers when a token is wrong',
      blocks: [
        {
          type: 'p',
          text: 'The resource server follows RFC 6750: problems go in the `WWW-Authenticate` header, with an empty body. Spring Security 7 also adds a `resource_metadata` link (RFC 9728) pointing at `/.well-known/oauth-protected-resource`, so clients can discover which authorization server to use.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET /api/me                                   (no Authorization header)
401  WWW-Authenticate: Bearer resource_metadata="https://api.taskflow.ma/.well-known/oauth-protected-resource"

GET /api/me   Authorization: Bearer garbage
401  WWW-Authenticate: Bearer error="invalid_token",
     error_description="An error occurred while attempting to decode the Jwt: Malformed token", ...

GET /api/me   Authorization: Bearer <expired token>
401  ... error_description="An error occurred while attempting to decode the Jwt: Jwt expired at 2026-11-28T20:45:55Z"

GET /api/me   Authorization: Bearer <token with "iss": "https://evil.example">
401  ... error_description="An error occurred while attempting to decode the Jwt: The iss claim is not valid"

DELETE /api/projects/3   Authorization: Bearer <MEMBER token>
403  WWW-Authenticate: Bearer error="insufficient_scope",
     error_description="The request requires higher privileges than provided by the access token."`,
          caption: 'Observed on Spring Security 7.2 with the configuration above. Expiry is checked with a 60-second clock skew by default.',
        },
        {
          type: 'p',
          text: 'Most front ends prefer a JSON body as well. Replace the defaults with your own `AuthenticationEntryPoint` and `AccessDeniedHandler` that write Problem Details; the trap is that invalid tokens are handled by the resource server\'s own entry point, so it must be set on `oauth2ResourceServer(...)` and not only in `exceptionHandling(...)`. That is shown in [Authorization and method security](/spring/method-security/#401-and-403).',
        },
      ],
    },
    {
      id: 'expiry-and-refresh',
      title: 'Expiry, refresh and revocation',
      blocks: [
        {
          type: 'p',
          text: 'A JWT is valid until `exp`, everywhere, with no server call. That is its strength (no lookup per request, any instance can validate) and its weakness: **you can\'t revoke one**. A stolen token, or one issued before a user was demoted, keeps working until it expires. The standard answer is two tokens:',
        },
        {
          type: 'table',
          head: ['', 'Access token', 'Refresh token'],
          rows: [
            ['Form', 'Signed JWT', 'Random opaque string (or a JWT), stored server side as a hash'],
            ['Lifetime', '5 to 15 minutes', 'Days to weeks, sliding'],
            ['Sent to', 'Every API call, `Authorization` header', 'Only `POST /api/auth/refresh`'],
            ['Revocable', 'No (wait for expiry)', 'Yes: delete the row; logout and "sign out everywhere" do this'],
            ['Storage in a browser', 'Memory', '`HttpOnly`, `Secure`, `SameSite=Strict` cookie scoped to the refresh path'],
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'RefreshTokens.java',
          code: `package com.taskflow.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.stereotype.Component;

/** Creates opaque refresh tokens; only their SHA-256 hash is stored, so a database leak can't be replayed. */
@Component
class RefreshTokens {

    record Issued(String token, String hash) {}

    private final SecureRandom random = new SecureRandom();

    Issued create() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        return new Issued(token, hash(token));
    }

    String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}`,
          caption: 'On refresh: look up the hash, check expiry and owner, **delete it and issue a new pair** (rotation). If an already-used refresh token shows up again, someone copied it: revoke the whole family for that user.',
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Pick the simplest thing that fits',
          text: 'Tokens make sense for mobile apps, several APIs, or an identity provider you already have. For a single web front end on the same site, a server session with an `HttpOnly` cookie (plus CSRF protection, and Spring Session with Redis for several instances) is simpler and revocable by design. "Stateless JWT everywhere" is a choice with costs, not a default.',
        },
      ],
    },
  ],
  takeaways: [
    'A resource server validates bearer tokens locally: `oauth2ResourceServer(o -> o.jwt(...))` plus a `JwtDecoder`, from `issuer-uri`/`jwk-set-uri` or your own bean.',
    'For self-issued tokens, `NimbusJwtEncoder.withSecretKey(...)` and `NimbusJwtDecoder.withSecretKey(...)` with HS256, a 256-bit secret from the environment and an issuer validator.',
    'The default converter maps `scope` to `SCOPE_` authorities; map a `roles` claim with `JwtGrantedAuthoritiesConverter` (`roles`, `ROLE_`) to use `hasRole`.',
    'Read the token with `@AuthenticationPrincipal Jwt`; failures are 401 or 403 with an RFC 6750 `WWW-Authenticate` header and no body by default.',
    'JWTs can\'t be revoked: keep access tokens short, rotate server-stored refresh tokens, or use sessions when they fit better.',
  ],
  interview: [
    {
      q: 'How does Spring Security validate a JWT on each request?',
      a: '`BearerTokenAuthenticationFilter` extracts the token from the `Authorization` header and calls a `JwtAuthenticationProvider`, which uses the `JwtDecoder`. `NimbusJwtDecoder` checks the signature with the configured key (a secret, or public keys from the JWK set by `kid`), then runs validators: `exp` and `nbf` with a 60-second skew, `iss`, and optionally `aud`. The `JwtAuthenticationConverter` turns claims into authorities and a `JwtAuthenticationToken` goes into the security context. No call to the authorization server is needed, except fetching and caching its keys.',
    },
    {
      q: 'HS256 or RS256 for your tokens?',
      a: 'HS256 uses one shared secret for signing and verifying, so it only fits when the same service issues and validates tokens. RS256 or ES256 sign with a private key and verify with a public one, so many services can verify without being able to mint tokens, and keys can rotate through a JWK set. With an identity provider it is always asymmetric; for a monolith with its own login, HS256 with a strong secret is acceptable.',
    },
    {
      q: 'How do you log a user out or revoke access when you use JWTs?',
      a: 'You can\'t invalidate a stateless access token, so I keep it short-lived, around 15 minutes, and make the long-lived part a refresh token stored server side as a hash. Logout deletes the refresh token; the access token expires soon after. Refresh tokens are rotated on each use and reuse of an old one revokes the user\'s tokens. If immediate revocation is a hard requirement, I either check a deny-list of token ids (losing some statelessness) or use server sessions instead.',
    },
    {
      q: 'Your token contains `"roles": ["ADMIN"]` but `hasRole(\'ADMIN\')` returns 403. Why?',
      a: 'The default `JwtAuthenticationConverter` only reads the `scope` or `scp` claim and prefixes values with `SCOPE_`, so the authentication has no `ROLE_ADMIN`. I configure a `JwtGrantedAuthoritiesConverter` with claim name `roles` and prefix `ROLE_` (or the Boot properties `authorities-claim-name` and `authority-prefix`). Alternatively the rule can check `hasAuthority(\'SCOPE_admin\')` if the provider expresses it as a scope.',
    },
  ],
  quiz: [
    {
      q: 'A token\'s payload is `{"sub":"amal","scope":"tasks:read"}` and the resource server uses the default converter. Which check passes?',
      options: [
        '`hasRole(\'tasks:read\')`',
        '`hasAuthority(\'tasks:read\')`',
        '`hasAuthority(\'SCOPE_tasks:read\')`',
        '`hasRole(\'USER\')`',
      ],
      answer: 2,
      explain: 'Scopes become authorities with the `SCOPE_` prefix. `hasAuthority(\'tasks:read\')` looks for the bare string, and `hasRole` adds `ROLE_`.',
    },
    {
      q: 'A request carries an expired token. What does the default resource server configuration return?',
      options: [
        '403 with `error="insufficient_scope"`',
        '401 with `WWW-Authenticate: Bearer error="invalid_token"` and a description mentioning the expiry',
        '200, because the signature is valid',
        '500 with a `JwtException` stack trace',
      ],
      answer: 1,
      explain: 'Validation failures are authentication failures: 401 with an `invalid_token` error in the header, per RFC 6750. 403 is for a valid token that lacks permission.',
    },
    {
      q: 'Where should a self-issued HS256 secret come from?',
      options: [
        'A constant in `JwtConfig`',
        '`application.yml` committed with the code',
        'An environment variable or secret store, at least 256 random bits',
        'The user\'s password hash',
      ],
      answer: 2,
      explain: 'Anyone with the secret can forge tokens for any user, so it must be strong and kept out of the repository. Inject it as configuration from the environment or a vault.',
    },
    {
      q: 'Which statement about the JWT payload is true?',
      options: [
        'It is encrypted with the signing key',
        'It is only base64url-encoded: anyone holding the token can read the claims',
        'It can\'t contain custom claims',
        'Spring Security strips it before the controller',
      ],
      answer: 1,
      explain: 'A signed JWT (JWS) guarantees integrity, not confidentiality. Keep claims to identifiers and permissions; encrypted JWTs (JWE) exist but are rarely needed.',
    },
  ],
  sources: [
    { title: 'Spring Security reference: OAuth 2.0 Resource Server JWT', url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html' },
    { title: 'Spring Security reference: OAuth 2.0 Resource Server', url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/index.html' },
    { title: 'Spring Security reference: What\'s new in 7.0 (NimbusJwtEncoder builder)', url: 'https://docs.spring.io/spring-security/reference/7.0/whats-new.html' },
    { title: 'RFC 6750: OAuth 2.0 Bearer Token Usage', url: 'https://www.rfc-editor.org/rfc/rfc6750' },
  ],
  related: ['spring/authentication-and-passwords', 'spring/method-security', 'spring/web-layer-tests', 'build/security'],
  glossary: [
    {
      term: 'Resource server',
      definition: 'An API that accepts OAuth2 access tokens and validates them, as opposed to the authorization server that issues them.',
    },
    {
      term: 'JWK set',
      definition: 'A JSON document of public keys (JSON Web Keys) published by an authorization server, used to verify token signatures by key id.',
    },
    {
      term: 'Refresh token',
      definition: 'A long-lived, revocable credential used only to obtain new short-lived access tokens.',
    },
  ],
};

export default lesson;
