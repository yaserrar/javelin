import type { Lesson } from '../../schema';

const lesson: Lesson = {
  track: 'build',
  slug: 'security',
  title: '8 · Security',
  summary: 'Secure TaskFlow end to end: password hashes and roles in a `V2` migration, registration and a login endpoint that issues self-signed HS256 JWTs, a stateless resource-server `SecurityFilterChain`, `@PreAuthorize` so only a project\'s owner or an admin can change it, 401 and 403 as Problem Details, and tests that send tokens.',
  level: 'intermediate',
  minutes: 30,
  objectives: [
    'Store users with bcrypt password hashes and roles, through a migration that keeps existing rows valid',
    'Issue signed JWTs from a login endpoint with `NimbusJwtEncoder` and validate them as an OAuth2 resource server',
    'Configure a stateless `SecurityFilterChain`: public registration, login and health, everything else authenticated, CSRF off for a token API',
    'Enforce "only the owner or an admin" with `@PreAuthorize` and a custom authorization bean, and answer 401/403 with Problem Details',
    'Update slice and end-to-end tests to send tokens with `jwt()` and real logins',
  ],
  prerequisites: ['build/tests', 'spring/security-architecture', 'spring/jwt-resource-server'],
  sections: [
    {
      id: 'plan',
      title: 'The plan: TaskFlow issues its own tokens',
      blocks: [
        {
          type: 'p',
          text: 'TaskFlow has no identity provider, so it logs users in itself and hands out **JWTs** (signed JSON tokens) that clients send back in `Authorization: Bearer …`. Spring Security calls an API that validates such tokens a **resource server**. The flow: register with a password, exchange email and password for a token once, then call the API with the token. The theory is in [JWT and the resource server](/spring/jwt-resource-server/#self-issued); this step builds it.',
        },
        {
          type: 'table',
          head: ['Request', 'Who may call it'],
          rows: [
            ['`POST /api/users` (register), `POST /api/auth/token` (login)', 'anyone'],
            ['`GET /actuator/health`', 'anyone (load balancers, step 10)'],
            ['`PUT /api/projects/{id}`, `DELETE /api/projects/{id}`', 'the project\'s owner, or an `ADMIN`'],
            ['everything else', 'any authenticated user'],
            ['no or invalid token', '`401` Problem Details'],
            ['valid token, not allowed', '`403` Problem Details'],
          ],
        },
        {
          type: 'compare',
          title: 'Protecting routes with a JWT',
          left: {
            label: 'NestJS (passport-jwt)',
            lang: 'ts',
            code: `@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET,
    });
  }
  validate(payload: JwtPayload) { return { id: payload.sub, roles: payload.roles }; }
}
// on each controller: @UseGuards(AuthGuard('jwt'), RolesGuard)`,
          },
          right: {
            label: 'Spring Security',
            lang: 'java',
            verify: 'fragment',
            code: `@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
            .authorizeHttpRequests(auth -> auth
                    .requestMatchers(HttpMethod.POST, "/api/auth/token").permitAll()
                    .anyRequest().authenticated())        // deny by default
            .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> ...))
            .build();
}`,
          },
          note: 'In NestJS you add a guard where you remember to; in Spring every request passes the filter chain and the last rule, `anyRequest().authenticated()`, protects whatever you forgot. Decoding and validating the token is the resource server\'s job; you only provide a `JwtDecoder`.',
        },
      ],
    },
    {
      id: 'setup',
      title: 'Dependency, migration and secret',
      blocks: [
        {
          type: 'p',
          text: 'Add the resource-server starter (it brings `spring-boot-starter-security`) and its test starter (it brings `spring-security-test`). This is the full `build.gradle` from now on:',
        },
        {
          type: 'code',
          lang: 'gradle',
          file: 'build.gradle',
          code: `plugins {
	id 'java'
	id 'org.springframework.boot' version '4.2.0'
	id 'io.spring.dependency-management' version '1.1.7'
}

group = 'dev.taskflow'
version = '0.0.1-SNAPSHOT'

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(21)
	}
}

repositories {
	mavenCentral()
}

dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-actuator'
	implementation 'org.springframework.boot:spring-boot-starter-data-jpa'
	implementation 'org.springframework.boot:spring-boot-starter-flyway'
	implementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server'
	implementation 'org.springframework.boot:spring-boot-starter-validation'
	implementation 'org.springframework.boot:spring-boot-starter-webmvc'
	implementation 'org.flywaydb:flyway-database-postgresql'
	developmentOnly 'org.springframework.boot:spring-boot-docker-compose'
	runtimeOnly 'org.postgresql:postgresql'
	testImplementation 'org.springframework.boot:spring-boot-starter-actuator-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-data-jpa-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-flyway-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-security-oauth2-resource-server-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-validation-test'
	testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
	testImplementation 'org.springframework.boot:spring-boot-testcontainers'
	testImplementation 'org.testcontainers:testcontainers-junit-jupiter'
	testImplementation 'org.testcontainers:testcontainers-postgresql'
	testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

tasks.named('test') {
	useJUnitPlatform()
	testLogging {
		events 'passed', 'skipped', 'failed'
	}
}`,
          highlight: [24, 33],
        },
        {
          type: 'p',
          text: 'Then a second migration. Never edit `V1`: it has run on every database already. `V2` must also work on the data you have, so `password_hash` is nullable (existing users have none and can\'t log in until they get one) and `role` has a default. Projects get an owner, nullable for the same reason.',
        },
        {
          type: 'code',
          lang: 'sql',
          file: 'V2__add_passwords_roles_and_owners.sql',
          code: `alter table users
    add column password_hash varchar(100),
    add column role          varchar(20) not null default 'USER',
    add constraint ck_users_role check (role in ('USER', 'ADMIN'));

alter table projects
    add column owner_id bigint,
    add constraint fk_projects_owner foreign key (owner_id) references users (id);

create index ix_projects_owner_id on projects (owner_id);`,
          caption: '`src/main/resources/db/migration/V2__add_passwords_roles_and_owners.sql`. bcrypt hashes with the `{bcrypt}` prefix are 68 characters; `varchar(100)` leaves room for another algorithm.',
        },
        {
          type: 'p',
          text: 'Tokens are signed with **HS256**, an HMAC with a secret key: whoever knows the secret can mint tokens, including admin ones. It comes from the environment variable `TASKFLOW_JWT_SECRET`, never from the repository. In development, put it in the `.env` file that step 1 added to `.gitignore`, and import that file from `application.yml`:',
        },
        {
          type: 'code',
          lang: 'bash',
          code: `printf 'TASKFLOW_JWT_SECRET=%s\\n' "$(openssl rand -base64 32)" > .env`,
          caption: '32 random bytes, base64-encoded: a 256-bit key, the minimum for HS256.',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'application.yml',
          code: `spring:
  application:
    name: taskflow
  config:
    import: optional:file:.env[.properties]
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate

taskflow:
  jwt:
    secret: \${TASKFLOW_JWT_SECRET}`,
          highlight: [4, 5, 11, 12, 13],
          caption: '`optional:` so the app also starts without a `.env` (in production the variable is set by the platform). The file is read as properties, and its keys get no relaxed binding: that is why `${TASKFLOW_JWT_SECRET}` is referenced explicitly. See [Secrets, .env files and containers](/spring/configuration-and-profiles/#secrets).',
        },
        {
          type: 'code',
          lang: 'text',
          code: `Caused by: org.springframework.util.PlaceholderResolutionException: Could not resolve placeholder 'TASKFLOW_JWT_SECRET' in value "\${TASKFLOW_JWT_SECRET}" <-- "\${taskflow.jwt.secret}"`,
          caption: 'Real startup failure without `.env` or the variable. There is no default on purpose: a missing secret must stop the deploy, not fall back to a value everybody knows.',
        },
      ],
    },
    {
      id: 'users',
      title: 'Users with password hashes and roles',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Role.java',
          code: `package dev.taskflow.user;

public enum Role {
    USER, ADMIN
}`,
          caption: '`user/Role.java`. Two coarse roles; per-project rights come from ownership below.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'User.java',
          code: `package dev.taskflow.user;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(nullable = false, length = 100)
    private String displayName;

    @Column(length = 100)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected User() {
        // for JPA
    }

    /** A user without a password (created before step 8, or invited): can't log in yet. */
    public User(String email, String displayName, Instant createdAt) {
        this(email, displayName, null, createdAt);
    }

    public User(String email, String displayName, String passwordHash, Instant createdAt) {
        this.email = email;
        this.displayName = displayName;
        this.passwordHash = passwordHash;
        this.role = Role.USER;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}`,
          highlight: [28, 29, 31, 32, 33, 42, 43, 44, 45, 47, 50, 51, 67, 68, 69, 71, 72, 73],
          caption: '`user/User.java`. The three-argument constructor stays: it describes a real state (a user without a password) and the existing tests use it. Every new registration has a role of `USER`; admins are promoted in the database.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserRepository.java',
          code: `package dev.taskflow.user;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Long> {

    boolean existsByEmail(String email);

    Optional<User> findByEmail(String email);

    List<User> findAllByOrderByDisplayNameAsc();
}`,
          highlight: [12],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'CreateUserRequest.java',
          code: `package dev.taskflow.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(max = 100) String displayName,
        @NotBlank @Size(min = 12, max = 72) String password) {

    @Override
    public String toString() { // never print the password, not even in a debug log
        return "CreateUserRequest[email=" + email + ", displayName=" + displayName + ", password=***]";
    }
}`,
          highlight: [9, 10, 12, 13, 14, 15],
          caption: 'A record\'s generated `toString()` prints every component. Overriding it keeps the raw password out of logs and exception messages.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserResponse.java',
          code: `package dev.taskflow.user;

import java.time.Instant;

public record UserResponse(Long id, String email, String displayName, Role role, Instant createdAt) {

    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole(),
                user.getCreatedAt());
    }
}`,
          highlight: [5, 8, 9],
          caption: 'The role is exposed, the hash never: the response record simply has no component for it.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserService.java',
          code: `package dev.taskflow.user;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.List;
import java.util.Locale;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.taskflow.common.BusinessRuleException;
import dev.taskflow.common.ConflictException;
import dev.taskflow.common.NotFoundException;

@Service
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public UserService(UserRepository users, PasswordEncoder passwordEncoder, Clock clock) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Transactional
    public UserResponse create(CreateUserRequest request) {
        var email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ConflictException("email-taken", "Email " + email + " is already registered");
        }
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) { // bcrypt's hard limit
            throw new BusinessRuleException("password-too-long", "The password must not exceed 72 bytes");
        }
        var hash = passwordEncoder.encode(request.password()); // "{bcrypt}$2a$10$..."
        var user = users.save(new User(email, request.displayName().trim(), hash, clock.instant()));
        return UserResponse.from(user);
    }

    public List<UserResponse> list() {
        return users.findAllByOrderByDisplayNameAsc().stream().map(UserResponse::from).toList();
    }

    public UserResponse get(Long id) {
        return users.findById(id)
                .map(UserResponse::from)
                .orElseThrow(() -> new NotFoundException("User", id));
    }
}`,
          highlight: [21, 24, 26, 36, 37, 38, 39],
          caption: '`user/UserService.java`. The `PasswordEncoder` bean comes from `SecurityConfig` below.',
        },
        {
          type: 'callout',
          kind: 'pitfall',
          title: 'bcrypt stops at 72 bytes',
          text: 'bcrypt only uses the first 72 bytes of a password, and Spring Security 7\'s `BCryptPasswordEncoder` rejects longer input with an exception, which would be a `500`. `@Size(max = 72)` counts characters, not bytes: 40 × `é` is 40 characters and 80 bytes in UTF-8. Hence the byte check in the service, which answers `422` `password-too-long`. Hashing and `DelegatingPasswordEncoder` are explained in [Authentication and passwords](/spring/authentication-and-passwords/#password-encoding).',
        },
      ],
    },
    {
      id: 'tokens',
      title: 'Logging in: issuing a token',
      blocks: [
        {
          type: 'p',
          text: 'Create the package `dev.taskflow.security`. First the keys: one `SecretKey` built from the configured secret, used by a `JwtEncoder` (to sign) and a `JwtDecoder` (to verify). Declaring a `JwtDecoder` bean is also what tells Boot not to create its default in-memory user with a generated password.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'JwtConfig.java',
          code: `package dev.taskflow.security;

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

@Configuration(proxyBeanMethods = false)
class JwtConfig {

    private final SecretKey key;

    JwtConfig(@Value("\${taskflow.jwt.secret}") String secret) {
        var bytes = Base64.getDecoder().decode(secret);
        if (bytes.length < 32) {
            throw new IllegalStateException("taskflow.jwt.secret must be at least 256 bits (32 bytes, base64)");
        }
        this.key = new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder() {
        return NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    JwtDecoder jwtDecoder() {
        var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(TokenService.ISSUER)); // exp, nbf, iss
        return decoder;
    }
}`,
          caption: '`security/JwtConfig.java`. A short or missing secret fails at startup. `createDefaultWithIssuer` checks expiry (with 60 s of clock skew), not-before and the `iss` claim.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TokenService.java',
          code: `package dev.taskflow.security;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.taskflow.user.User;
import dev.taskflow.user.UserRepository;

@Service
@Transactional(readOnly = true)
public class TokenService {

    public record TokenResponse(String accessToken, String tokenType, long expiresIn) {
    }

    static final String ISSUER = "taskflow";
    private static final Duration TTL = Duration.ofHours(1);

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder jwtEncoder;
    private final Clock clock;
    private final String dummyHash;

    public TokenService(UserRepository users, PasswordEncoder passwordEncoder, JwtEncoder jwtEncoder, Clock clock) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtEncoder = jwtEncoder;
        this.clock = clock;
        this.dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public TokenResponse login(String email, String password) {
        var user = users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(found -> found.getPasswordHash() != null);
        // Hash even when the email is unknown: the response time must not reveal who has an account.
        var matches = passwordEncoder.matches(password, user.map(User::getPasswordHash).orElse(dummyHash));
        if (user.isEmpty() || !matches) {
            throw new BadCredentialsException("Invalid email or password");
        }
        return issue(user.get());
    }

    private TokenResponse issue(User user) {
        var now = clock.instant();
        var claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(user.getId().toString())
                .issuedAt(now)
                .expiresAt(now.plus(TTL))
                .claim("email", user.getEmail())
                .claim("roles", List.of(user.getRole().name()))
                .build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        var token = jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new TokenResponse(token, "Bearer", TTL.toSeconds());
    }
}`,
          highlight: [43, 49, 50, 51, 52, 61, 65],
          caption: '`security/TokenService.java`. `sub` is the user id, so the API never needs the email to find the caller; `roles` drives `hasRole(...)`.',
        },
        {
          type: 'list',
          items: [
            '**One answer for every failure.** Unknown email, user without a password, wrong password: always `BadCredentialsException`. Telling them apart would let anyone probe which emails have accounts.',
            '**Hash even when there is nothing to compare.** bcrypt takes tens of milliseconds on purpose; returning immediately for unknown emails would reveal them through the response time. The dummy hash costs the same.',
            'No `AuthenticationManager` or `UserDetailsService`: with one login endpoint and our own `User`, checking the hash directly is simpler. The framework way is in [Wiring the AuthenticationManager](/spring/authentication-and-passwords/#authentication-manager).',
          ],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'AuthController.java',
          code: `package dev.taskflow.security;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.taskflow.common.Problems;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

@RestController
@RequestMapping("/api/auth")
class AuthController {

    record LoginRequest(@NotBlank String email, @NotBlank String password) {
        @Override
        public String toString() {
            return "LoginRequest[email=" + email + ", password=***]";
        }
    }

    private final TokenService tokens;

    AuthController(TokenService tokens) {
        this.tokens = tokens;
    }

    @PostMapping("/token")
    TokenService.TokenResponse token(@Valid @RequestBody LoginRequest request) {
        return tokens.login(request.email(), request.password());
    }

    // Local to this controller: unknown email and wrong password get the same answer.
    @ExceptionHandler
    ProblemDetail badCredentials(BadCredentialsException ex) {
        return Problems.of(HttpStatus.UNAUTHORIZED, "bad-credentials", "Authentication failed",
                "Invalid email or password");
    }
}`,
          caption: '`security/AuthController.java`. An `@ExceptionHandler` inside a controller wins over the advice, and only applies to this controller.',
        },
      ],
    },
    {
      id: 'filter-chain',
      title: 'The filter chain, and 401/403 as Problem Details',
      blocks: [
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'SecurityConfig.java',
          code: `package dev.taskflow.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http, JsonMapper json) throws Exception {
        var problems = new ProblemDetailsSecurityHandler(json);
        return http
                .csrf(AbstractHttpConfigurer::disable) // no cookies: a token in a header can't be forged by another site
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/users", "/api/auth/token").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth -> oauth
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                        .authenticationEntryPoint(problems)   // bad or expired token
                        .accessDeniedHandler(problems))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(problems)   // no token at all
                        .accessDeniedHandler(problems))       // @PreAuthorize said no
                .build();
    }

    /** "roles": ["ADMIN"] in the token becomes the authority ROLE_ADMIN, so hasRole('ADMIN') works. */
    public static JwtAuthenticationConverter jwtAuthenticationConverter() {
        var authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName("roles");
        authorities.setAuthorityPrefix("ROLE_");
        var converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder(); // bcrypt, with an {id} prefix
    }
}`,
          highlight: [19, 26, 27, 29, 30, 31, 33, 34, 36, 37, 45, 46],
          caption: '`security/SecurityConfig.java`, `public` because the web tests import it. Rules are checked top to bottom; the first match wins.',
        },
        {
          type: 'list',
          items: [
            '**CSRF off.** CSRF attacks ride on credentials the browser sends by itself, such as cookies. A bearer token is added by the client\'s code, so another site can\'t make the browser send it. Keep CSRF on if you ever put the token in a cookie. See [Stateless APIs, CSRF and CORS](/spring/security-architecture/#stateless-csrf-cors).',
            '**`STATELESS`**: no `HttpSession`, no `JSESSIONID` cookie; every request is authenticated by its token alone, so any instance can serve it.',
            '**The converter.** By default Spring maps the `scope` claim to `SCOPE_…` authorities. TaskFlow\'s tokens carry `roles`, so the converter reads that claim and adds `ROLE_`, which is what `hasRole(\'ADMIN\')` checks. See [Claims, authorities and the principal](/spring/jwt-resource-server/#claims-and-principal).',
            '**`@EnableMethodSecurity`** switches on `@PreAuthorize`, used on `ProjectService` below.',
            '**Entry point and access-denied handler twice.** Invalid or expired tokens are rejected by the resource server\'s own entry point, a missing token by the one in `exceptionHandling`; set yours in both places or some `401`s keep an empty body.',
          ],
        },
        {
          type: 'p',
          text: 'The resource server\'s default `401` and `403` have an empty body and the details in a `WWW-Authenticate` header (RFC 6750). Keep the header for standard clients, add the Problem Details body for everyone else:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProblemDetailsSecurityHandler.java',
          code: `package dev.taskflow.security;

import java.io.IOException;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;

import dev.taskflow.common.Problems;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

/** 401 and 403 as Problem Details, keeping the standard WWW-Authenticate header. */
class ProblemDetailsSecurityHandler implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final AuthenticationEntryPoint bearerEntryPoint = new BearerTokenAuthenticationEntryPoint();
    private final AccessDeniedHandler bearerAccessDenied = new BearerTokenAccessDeniedHandler();
    private final JsonMapper json;

    ProblemDetailsSecurityHandler(JsonMapper json) {
        this.json = json;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException ex) throws IOException, ServletException {
        bearerEntryPoint.commence(request, response, ex); // 401 + WWW-Authenticate: Bearer ...
        write(response, HttpStatus.UNAUTHORIZED, "unauthorized", "Authentication required",
                "A valid bearer token is required");
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException ex) throws IOException, ServletException {
        bearerAccessDenied.handle(request, response, ex); // 403 + WWW-Authenticate: Bearer ...
        write(response, HttpStatus.FORBIDDEN, "forbidden", "Access denied",
                "You are not allowed to do this");
    }

    private void write(HttpServletResponse response, HttpStatus status, String code, String title,
                       String detail) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), Problems.of(status, code, title, detail));
    }
}`,
          caption: '`security/ProblemDetailsSecurityHandler.java`. The detail is fixed: the real reason ("Jwt expired at…") is in the header for the client that sent the token, not spelled out for whoever is probing. `JsonMapper` is Boot\'s Jackson 3 mapper.',
        },
        {
          type: 'p',
          text: 'Both this handler and `ApiExceptionHandler` now build the same body, so move the builder of step 6 into a small public class in `common`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Problems.java',
          code: `package dev.taskflow.common;

import java.net.URI;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

/** Builds TaskFlow's Problem Details: one place for the type URI and the code. */
public final class Problems {

    private static final String BASE = "https://taskflow.dev/problems/";

    private Problems() {
    }

    public static ProblemDetail of(HttpStatus status, String code, String title, String detail) {
        var problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setType(URI.create(BASE + code));
        problem.setTitle(title);
        problem.setProperty("code", code);
        return problem;
    }
}`,
          caption: '`common/Problems.java`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ApiExceptionHandler.java',
          code: `package dev.taskflow.common;

import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.exc.MismatchedInputException;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    /** One entry of the {@code errors} list of a 400. */
    record InvalidField(String field, String message) {
    }

    @ExceptionHandler
    ProblemDetail domain(DomainException ex) {
        return switch (ex) {
            case NotFoundException e ->
                    Problems.of(HttpStatus.NOT_FOUND, e.code(), "Resource not found", e.getMessage());
            case ConflictException e ->
                    Problems.of(HttpStatus.CONFLICT, e.code(), "Conflict with the current state", e.getMessage());
            case BusinessRuleException e ->
                    Problems.of(HttpStatus.UNPROCESSABLE_CONTENT, e.code(), "Business rule violated", e.getMessage());
        };
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var errors = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> new InvalidField(error.getField(), error.getDefaultMessage()))
                .sorted(Comparator.comparing(InvalidField::field).thenComparing(InvalidField::message))
                .toList();
        var body = Problems.of(HttpStatus.BAD_REQUEST, "validation", "Invalid request",
                "The request has " + errors.size() + " invalid field(s)");
        body.setProperty("errors", errors);
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        var body = Problems.of(HttpStatus.BAD_REQUEST, "malformed-body", "Malformed request body",
                "The body is not valid JSON for this endpoint");
        if (ex.getCause() instanceof MismatchedInputException mismatch && !mismatch.getPath().isEmpty()) {
            var field = mismatch.getPath().stream()
                    .map(JacksonException.Reference::getPropertyName)
                    .filter(Objects::nonNull)
                    .collect(Collectors.joining("."));
            var type = mismatch.getTargetType();
            var message = type != null && type.isEnum()
                    ? "must be one of " + Arrays.toString(type.getEnumConstants())
                    : "has the wrong type";
            body.setDetail("Field '" + field + "' " + message);
            body.setProperty("errors", List.of(new InvalidField(field, message)));
        }
        return handleExceptionInternal(ex, body, headers, status, request);
    }

    @ExceptionHandler
    ProblemDetail concurrentUpdate(OptimisticLockingFailureException ex) {
        log.info("Concurrent update rejected: {}", ex.getMessage());
        return Problems.of(HttpStatus.CONFLICT, "concurrent-update", "Concurrent update",
                "The resource was changed by another request; reload it and try again");
    }

    @ExceptionHandler
    ProblemDetail integrity(DataIntegrityViolationException ex) {
        log.warn("Integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return Problems.of(HttpStatus.CONFLICT, "conflict", "Conflict with existing data",
                "The request conflicts with data that already exists");
    }

    /** Not ours: rethrowing lets Spring Security answer 401/403 (see SecurityConfig). */
    @ExceptionHandler({AccessDeniedException.class, AuthenticationException.class})
    void security(RuntimeException ex) {
        throw ex;
    }

    @ExceptionHandler
    ProblemDetail unexpected(Exception ex, HttpServletRequest request) {
        log.error("Unexpected error on {} {}", request.getMethod(), request.getRequestURI(), ex);
        return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "Internal error",
                "Something went wrong on our side");
    }
}`,
          highlight: [44, 46, 48, 59, 68, 88, 95, 99, 100, 101, 102, 108],
          caption: '`common/ApiExceptionHandler.java`: `Problems.of(...)` replaces the private `problem(...)`, and one new handler. Without it, the `AccessDeniedException` thrown by `@PreAuthorize` would reach the catch-all and become a `500`.',
        },
        {
          type: 'callout',
          kind: 'note',
          title: 'Why rethrowing works',
          text: 'When an `@ExceptionHandler` method throws the exception it received, Spring MVC treats it as "not handled here" and lets it propagate. It leaves the `DispatcherServlet` and reaches Spring Security\'s `ExceptionTranslationFilter`, which calls the access-denied handler above. One place decides what `401` and `403` look like.',
        },
        {
          type: 'p',
          text: 'Finally, an endpoint for "who am I?". `@AuthenticationPrincipal Jwt jwt` injects the validated token, the Spring equivalent of `req.user`:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'UserController.java',
          code: `package dev.taskflow.user;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/users")
class UserController {

    private final UserService users;

    UserController(UserService users) {
        this.users = users;
    }

    @PostMapping
    ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        var user = users.create(request);
        var location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(user.id()).toUri();
        return ResponseEntity.created(location).body(user);
    }

    @GetMapping
    List<UserResponse> list() {
        return users.list();
    }

    @GetMapping("/me")
    UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return users.get(Long.valueOf(jwt.getSubject()));
    }

    @GetMapping("/{id}")
    UserResponse get(@PathVariable Long id) {
        return users.get(id);
    }
}`,
          highlight: [41, 42, 43, 44],
          caption: '`/me` is declared before `/{id}`, but order doesn\'t matter: Spring MVC prefers the literal path over the pattern.',
        },
      ],
    },
    {
      id: 'ownership',
      title: 'Only the owner or an admin changes a project',
      blocks: [
        {
          type: 'p',
          text: 'Whoever creates a project owns it. The entity gets a lazy `owner`, the response its id, and the repository a query that reads only the owner id for the authorization check.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'Project.java',
          code: `package dev.taskflow.project;

import java.time.Instant;

import dev.taskflow.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, updatable = false, length = 10)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 2000)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", updatable = false)
    private User owner;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    protected Project() {
        // for JPA
    }

    /** A project without an owner (created before step 8): only an admin can change it. */
    public Project(String code, String name, String description, Instant now) {
        this(code, name, description, null, now);
    }

    public Project(String code, String name, String description, User owner, Instant now) {
        this.code = code;
        this.name = name;
        this.description = description;
        this.owner = owner;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void update(String name, String description, Instant now) {
        this.name = name;
        this.description = description;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public User getOwner() {
        return owner;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}`,
          highlight: [33, 34, 35, 47, 48, 49, 50, 52, 56, 83, 84, 85],
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectRepository.java',
          code: `package dev.taskflow.project;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    boolean existsByCode(String code);

    @Query("select p.owner.id from Project p where p.id = :id")
    Optional<Long> findOwnerId(Long id);

    @Query("""
            select new dev.taskflow.project.ProjectSummary(
                p.id, p.code, p.name,
                count(t),
                count(case when t.status <> dev.taskflow.task.TaskStatus.DONE then 1 end))
            from Project p
            left join Task t on t.project = p
            group by p.id, p.code, p.name
            order by p.name
            """)
    List<ProjectSummary> findSummaries();
}`,
          highlight: [13, 14],
          caption: '`p.owner.id` reads the foreign key column; no join to `users`. A project without an owner gives an empty `Optional`.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectResponse.java',
          code: `package dev.taskflow.project;

import java.time.Instant;

public record ProjectResponse(Long id, String code, String name, String description, Long ownerId,
                              Instant createdAt, Instant updatedAt) {

    public static ProjectResponse from(Project project) {
        var owner = project.getOwner(); // a lazy proxy: getId() needs no query
        return new ProjectResponse(project.getId(), project.getCode(), project.getName(),
                project.getDescription(), owner == null ? null : owner.getId(),
                project.getCreatedAt(), project.getUpdatedAt());
    }
}`,
          highlight: [5, 9, 11, 12],
        },
        {
          type: 'p',
          text: 'The rule itself is plain Java in a bean, called from a one-line SpEL expression. `@projectAccess` is the bean named `projectAccess`; `authentication` is the current `JwtAuthenticationToken`, whose name is the token\'s `sub`. See [Custom authorization beans](/spring/method-security/#authorization-beans).',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectAccess.java',
          code: `package dev.taskflow.project;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

/** Authorization rules for projects, called from @PreAuthorize as {@code @projectAccess}. */
@Component("projectAccess")
public class ProjectAccess {

    private final ProjectRepository projects;

    ProjectAccess(ProjectRepository projects) {
        this.projects = projects;
    }

    public boolean isOwner(Long projectId, Authentication authentication) {
        return projects.findOwnerId(projectId)
                .map(ownerId -> ownerId.toString().equals(authentication.getName())) // name = JWT "sub"
                .orElse(false);
    }
}`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectService.java',
          code: `package dev.taskflow.project;

import java.time.Clock;
import java.util.List;
import java.util.Locale;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.taskflow.common.ConflictException;
import dev.taskflow.common.NotFoundException;
import dev.taskflow.user.UserRepository;

@Service
@Transactional(readOnly = true)
public class ProjectService {

    private static final String OWNER_OR_ADMIN = "hasRole('ADMIN') or @projectAccess.isOwner(#id, authentication)";

    private final ProjectRepository projects;
    private final UserRepository users;
    private final Clock clock;

    public ProjectService(ProjectRepository projects, UserRepository users, Clock clock) {
        this.projects = projects;
        this.users = users;
        this.clock = clock;
    }

    @Transactional
    public ProjectResponse create(CreateProjectRequest request, Long ownerId) {
        var code = request.code().trim().toUpperCase(Locale.ROOT);
        if (projects.existsByCode(code)) {
            throw new ConflictException("project-code-taken", "Project code " + code + " is already used");
        }
        var owner = users.getReferenceById(ownerId); // a reference for the foreign key: no select
        var project = new Project(code, request.name().trim(), request.description(), owner, clock.instant());
        return ProjectResponse.from(projects.save(project));
    }

    public List<ProjectSummary> list() {
        return projects.findSummaries();
    }

    public ProjectResponse get(Long id) {
        return ProjectResponse.from(find(id));
    }

    @Transactional
    @PreAuthorize(OWNER_OR_ADMIN)
    public ProjectResponse update(Long id, UpdateProjectRequest request) {
        var project = find(id);
        project.update(request.name().trim(), request.description(), clock.instant());
        return ProjectResponse.from(project); // no save(): the change is flushed at commit
    }

    @Transactional
    @PreAuthorize(OWNER_OR_ADMIN)
    public void delete(Long id) {
        projects.delete(find(id)); // the database deletes its tasks (on delete cascade)
    }

    private Project find(Long id) {
        return projects.findById(id).orElseThrow(() -> new NotFoundException("Project", id));
    }
}`,
          highlight: [19, 22, 25, 27, 32, 37, 38, 51, 59],
          caption: '`project/ProjectService.java`. `#id` is the method parameter named `id` (the Boot Gradle plugin compiles with `-parameters`). `getReferenceById` returns a proxy, enough to set the foreign key without loading the user.',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'ProjectController.java',
          code: `package dev.taskflow.project;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/projects")
class ProjectController {

    private final ProjectService projects;

    ProjectController(ProjectService projects) {
        this.projects = projects;
    }

    @PostMapping
    ResponseEntity<ProjectResponse> create(@Valid @RequestBody CreateProjectRequest request,
                                           @AuthenticationPrincipal Jwt jwt) {
        var project = projects.create(request, Long.valueOf(jwt.getSubject())); // "sub" = user id
        var location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(project.id()).toUri();
        return ResponseEntity.created(location).body(project);
    }

    @GetMapping
    List<ProjectSummary> list() {
        return projects.list();
    }

    @GetMapping("/{id}")
    ProjectResponse get(@PathVariable Long id) {
        return projects.get(id);
    }

    @PutMapping("/{id}")
    ProjectResponse update(@PathVariable Long id, @Valid @RequestBody UpdateProjectRequest request) {
        return projects.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id) {
        projects.delete(id);
    }
}`,
          highlight: [33, 34, 35],
        },
        {
          type: 'callout',
          kind: 'principle',
          title: 'Rules on the service, not only on URLs',
          text: 'URL rules decide *who may call the API at all*; ownership depends on data, so it belongs where the data is, on the service method. A future endpoint, a scheduled job or a message listener that calls `ProjectService.update` gets the same check. The cost: method security only works on calls through the Spring proxy, so a call from inside `ProjectService` itself skips it, the same trap as `@Transactional` self-invocation.',
        },
      ],
    },
    {
      id: 'check',
      title: 'Check it works',
      blocks: [
        {
          type: 'p',
          text: 'Start the app. Flyway applies `V2` (`Migrating schema "public" to version "2 - add passwords roles and owners"`), and the users of steps 5–6 now exist without passwords: they can\'t log in. The simplest in development is a fresh database: `docker compose down`, then `./gradlew bootRun`. Then register two users and log in (real responses, JSON trimmed):',
        },
        {
          type: 'code',
          lang: 'http',
          code: `POST http://localhost:8080/api/users
Content-Type: application/json

{"email": "amal@taskflow.dev", "displayName": "Amal Idrissi", "password": "atlas-mountains-2026"}

###

POST http://localhost:8080/api/auth/token
Content-Type: application/json

{"email": "amal@taskflow.dev", "password": "atlas-mountains-2026"}`,
          output: `HTTP/1.1 201
Location: http://localhost:8080/api/users/1

{"id":1,"email":"amal@taskflow.dev","displayName":"Amal Idrissi","role":"USER","createdAt":"2026-11-28T23:24:08.295Z"}

HTTP/1.1 200
Content-Type: application/json

{"accessToken":"eyJraWQiOiJpZ0ZaR0VQbS1MMzYwYWp5SUVGaDBjaUFmcHZyc2tRVXh0YnB2Z2xtUkl3IiwiYWxnIjoiSFMyNTYifQ.eyJpc3Mi…",
 "tokenType":"Bearer","expiresIn":3600}`,
          caption: 'Register Karim the same way (`casablanca-port-77`). A password of `"short"` gets `400` with `{"field":"password","message":"size must be between 12 and 72"}`; a wrong password gets `401` with `"code":"bad-credentials"`.',
        },
        {
          type: 'code',
          lang: 'json',
          code: `header:  {"kid":"igFZGEPm-L360ajyIEFh0ciAfpvrskQUxtbpvglmRIw","alg":"HS256"}
payload: {"iss":"taskflow","sub":"1","exp":1795911848,"iat":1795908248,"email":"amal@taskflow.dev","roles":["USER"]}`,
          caption: 'The two first parts of the token, base64url-decoded (paste it into any JWT debugger, or `cut -d. -f2 | base64 -d`). Signed, not encrypted: anyone can read it, nobody can change it without the secret. Never put secrets or personal data beyond an id in it.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `GET http://localhost:8080/api/projects

###

POST http://localhost:8080/api/projects
Authorization: Bearer {{amalToken}}
Content-Type: application/json

{"code": "web", "name": "Website relaunch"}`,
          output: `HTTP/1.1 401
WWW-Authenticate: Bearer resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource"
Content-Type: application/problem+json

{"detail":"A valid bearer token is required","status":401,"title":"Authentication required",
 "type":"https://taskflow.dev/problems/unauthorized","code":"unauthorized"}

HTTP/1.1 201
Location: http://localhost:8080/api/projects/1

{"id":1,"code":"WEB","name":"Website relaunch","description":null,"ownerId":1,
 "createdAt":"2026-11-28T23:24:08.672Z","updatedAt":"2026-11-28T23:24:08.672Z"}`,
          caption: '`{{amalToken}}` is a variable of the IntelliJ / VS Code HTTP client; with curl, `-H "Authorization: Bearer $TOKEN"`. `Bearer garbage` also gets the `401` body, with `error="invalid_token"` and the reason in the header.',
        },
        {
          type: 'code',
          lang: 'http',
          code: `PUT http://localhost:8080/api/projects/1
Authorization: Bearer {{karimToken}}
Content-Type: application/json

{"name": "Karim was here"}`,
          output: `HTTP/1.1 403
WWW-Authenticate: Bearer error="insufficient_scope", error_description="The request requires higher privileges than provided by the access token.", error_uri="https://tools.ietf.org/html/rfc6750#section-3.1"
Content-Type: application/problem+json

{"detail":"You are not allowed to do this","status":403,"title":"Access denied",
 "type":"https://taskflow.dev/problems/forbidden","code":"forbidden"}`,
          caption: 'Karim is authenticated but not the owner. With Amal\'s token the same request answers `200`. Karim may still create tasks in the project: task rules are for any authenticated user.',
        },
        {
          type: 'p',
          text: 'Now make Karim an admin: `docker compose exec postgres psql -U taskflow -d taskflow -c "update users set role = \'ADMIN\' where email = \'karim@taskflow.dev\'"`. His **old** token still says `"roles":["USER"]`, so `DELETE /api/projects/1` with it is still `403`. After a new login his token says `"roles":["ADMIN"]` and the `PUT` answers `200`. A token is a snapshot taken at login: role changes and revocations only apply when it expires, which is why access tokens are short-lived (see [Expiry, refresh and revocation](/spring/jwt-resource-server/#expiry-and-refresh)).',
        },
        {
          type: 'p',
          text: 'The tests of step 7 now fail with `401`: they send no token. Give the web slice the real security rules and a fake token. A file named `application.yml` at the root of `src/test/resources` would *replace* the main one on the test classpath (checked: `spring.application.name` becomes `null`), so the test secret goes in `config/`, a second location Boot reads on top:',
        },
        {
          type: 'code',
          lang: 'yaml',
          file: 'src/test/resources/config/application.yml',
          code: `# Test-only additions to src/main/resources/application.yml (a file with the same name at the root
# of src/test/resources would hide the main one). Not a real secret: tests only.
taskflow:
  jwt:
    secret: dGVzdC1vbmx5LXNlY3JldC1mb3ItdGFza2Zsb3ctdGVzdHMtMzI=`,
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskControllerTest.java',
          code: `package dev.taskflow.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import dev.taskflow.common.ConflictException;
import dev.taskflow.security.SecurityConfig;

@WebMvcTest(TaskController.class)
@Import(SecurityConfig.class)
class TaskControllerTest {

    private static final Instant NOW = Instant.parse("2026-11-28T09:00:00Z");

    @Autowired
    private MockMvcTester mvc;

    @MockitoBean
    private TaskService tasks;

    @MockitoBean
    private JwtDecoder jwtDecoder; // SecurityConfig needs one; jwt() below never calls it

    @Test
    void withoutATokenTheAnswerIs401ProblemDetails() {
        assertThat(mvc.get().uri("/api/tasks/1"))
                .hasStatus(HttpStatus.UNAUTHORIZED)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().extractingPath("$.code").isEqualTo("unauthorized");
        then(tasks).shouldHaveNoInteractions();
    }

    @Test
    void createAnswers201WithLocationAndTheTask() {
        var created = new TaskResponse(7L, 1L, "Write the pricing page", null, TaskStatus.TODO,
                TaskPriority.HIGH, LocalDate.parse("2026-12-15"), null, NOW, NOW, null);
        given(tasks.create(eq(1L), any(CreateTaskRequest.class))).willReturn(created);

        var result = mvc.post().uri("/api/projects/1/tasks").with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"title": "Write the pricing page", "priority": "HIGH", "dueDate": "2026-12-15"}
                        """);

        assertThat(result)
                .hasStatus(HttpStatus.CREATED)
                .hasHeader("Location", "http://localhost/api/tasks/7")
                .bodyJson().isLenientlyEqualTo("""
                        {"id": 7, "projectId": 1, "status": "TODO", "dueDate": "2026-12-15", "assignee": null}
                        """);
    }

    @Test
    void aBlankTitleIs400WithFieldErrorsAndNeverReachesTheService() {
        var result = mvc.post().uri("/api/projects/1/tasks").with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"title": "  ", "assigneeId": 0}
                        """);

        assertThat(result)
                .hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson()
                .hasPathSatisfying("$.code", code -> assertThat(code).isEqualTo("validation"))
                .extractingPath("$.errors[*].field").asArray().containsExactly("assigneeId", "title");
        then(tasks).shouldHaveNoInteractions();
    }

    @Test
    void aDoneTaskIs409ProblemDetails() {
        given(tasks.assign(1L, 2L)).willThrow(
                new ConflictException("task-done", "Task 1 is done; reopen it before changing the assignee"));

        var result = mvc.put().uri("/api/tasks/1/assignee").with(jwt())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"userId": 2}
                        """);

        assertThat(result)
                .hasStatus(HttpStatus.CONFLICT)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().isLenientlyEqualTo("""
                        {"type": "https://taskflow.dev/problems/task-done", "status": 409, "code": "task-done",
                         "detail": "Task 1 is done; reopen it before changing the assignee"}
                        """);
    }
}`,
          highlight: [8, 27, 38, 39, 41, 42, 43, 44, 45, 46, 47, 48, 56, 72, 92],
          caption: '`@WebMvcTest` doesn\'t load `@Configuration` classes: without `@Import(SecurityConfig.class)` the test runs against Boot\'s default chain, not yours, and proves nothing about your rules. `jwt()` puts an authenticated `JwtAuthenticationToken` in the request; its default authority is `SCOPE_read` and it ignores your converter, so set `.authorities(...)` when a rule checks a role. See [Testing security](/spring/web-layer-tests/#testing-security).',
        },
        {
          type: 'p',
          text: 'The end-to-end test logs in for real, which also tests registration, hashing, signing and validation:',
        },
        {
          type: 'code',
          lang: 'java',
          verify: 'spring',
          file: 'TaskflowApiTest.java',
          code: `package dev.taskflow;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;

import dev.taskflow.project.ProjectResponse;
import dev.taskflow.security.TokenService.TokenResponse;
import dev.taskflow.task.TaskResponse;
import dev.taskflow.task.TaskStatus;
import dev.taskflow.user.UserResponse;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@Import(TestcontainersConfiguration.class)
class TaskflowApiTest {

    @Autowired
    private RestTestClient client;

    @Autowired
    private JdbcTemplate jdbc;

    private UserResponse amal;
    private UserResponse karim;
    private String amalToken;
    private String karimToken;

    @BeforeEach
    void registerAmalAndKarim() {
        jdbc.execute("truncate table tasks, projects, users restart identity");
        amal = register("amal@taskflow.dev", "Amal Idrissi", "atlas-mountains-2026");
        karim = register("karim@taskflow.dev", "Karim Benali", "casablanca-port-77");
        amalToken = login("amal@taskflow.dev", "atlas-mountains-2026");
        karimToken = login("karim@taskflow.dev", "casablanca-port-77");
    }

    @Test
    void aDoneTaskCannotBeReassigned() {
        var web = post(amalToken, "/api/projects", Map.of("code", "web", "name", "Website relaunch"),
                ProjectResponse.class);
        var task = post(amalToken, "/api/projects/" + web.id() + "/tasks",
                Map.of("title", "Write the pricing page", "assigneeId", amal.id()), TaskResponse.class);

        client.patch().uri("/api/tasks/{id}/status", task.id())
                .headers(headers -> headers.setBearerAuth(amalToken))
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("status", "DONE"))
                .exchange()
                .expectStatus().isOk();

        // read it back: proves the change was committed, not only returned
        var reloaded = client.get().uri("/api/tasks/{id}", task.id())
                .headers(headers -> headers.setBearerAuth(amalToken))
                .exchange()
                .expectStatus().isOk()
                .expectBody(TaskResponse.class).returnResult().getResponseBody();
        assertThat(reloaded.status()).isEqualTo(TaskStatus.DONE);
        assertThat(reloaded.completedAt()).isNotNull();

        client.put().uri("/api/tasks/{id}/assignee", task.id())
                .headers(headers -> headers.setBearerAuth(amalToken))
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("userId", karim.id()))
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody().jsonPath("$.code").isEqualTo("task-done");
    }

    @Test
    void onlyTheOwnerCanRenameAProject() {
        var web = post(amalToken, "/api/projects", Map.of("code", "web", "name", "Website relaunch"),
                ProjectResponse.class);
        assertThat(web.ownerId()).isEqualTo(amal.id());

        client.put().uri("/api/projects/{id}", web.id())
                .headers(headers -> headers.setBearerAuth(karimToken))
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("name", "Karim was here"))
                .exchange()
                .expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isEqualTo("forbidden");

        client.put().uri("/api/projects/{id}", web.id())
                .headers(headers -> headers.setBearerAuth(amalToken))
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("name", "Website relaunch 2027"))
                .exchange()
                .expectStatus().isOk();
    }

    @Test
    void aWrongPasswordGetsNoToken() {
        client.post().uri("/api/auth/token")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("email", "amal@taskflow.dev", "password", "wrong-password-123"))
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.code").isEqualTo("bad-credentials");
    }

    private UserResponse register(String email, String displayName, String password) {
        return client.post().uri("/api/users")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("email", email, "displayName", displayName, "password", password))
                .exchange()
                .expectStatus().isCreated()
                .expectBody(UserResponse.class).returnResult().getResponseBody();
    }

    private String login(String email, String password) {
        return client.post().uri("/api/auth/token")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("email", email, "password", password))
                .exchange()
                .expectStatus().isOk()
                .expectBody(TokenResponse.class).returnResult().getResponseBody().accessToken();
    }

    private <T> T post(String token, String uri, Map<String, Object> body, Class<T> type) {
        return client.post().uri(uri)
                .headers(headers -> headers.setBearerAuth(token))
                .contentType(MediaType.APPLICATION_JSON).body(body)
                .exchange()
                .expectStatus().isCreated()
                .expectBody(type).returnResult().getResponseBody();
    }
}`,
          highlight: [39, 40, 41, 42, 43, 44, 45, 80, 85, 86, 89, 90, 101, 105, 106],
        },
        {
          type: 'code',
          lang: 'bash',
          code: `./gradlew test`,
          output: `TaskflowApiTest > onlyTheOwnerCanRenameAProject() PASSED
TaskflowApiTest > aDoneTaskCannotBeReassigned() PASSED
TaskflowApiTest > aWrongPasswordGetsNoToken() PASSED
TaskflowApplicationTests > contextLoads() PASSED
ProjectRepositoryTest > theDatabaseRejectsADuplicateCode() PASSED
ProjectRepositoryTest > summariesCountAllTasksAndOpenTasksPerProject() PASSED
TaskControllerTest > aDoneTaskIs409ProblemDetails() PASSED
TaskControllerTest > aBlankTitleIs400WithFieldErrorsAndNeverReachesTheService() PASSED
TaskControllerTest > withoutATokenTheAnswerIs401ProblemDetails() PASSED
TaskControllerTest > createAnswers201WithLocationAndTheTask() PASSED
TaskRepositoryTest > loadsTheTasksOfAProjectWithTheirAssigneesInOneQuery() PASSED
TaskServiceTest > aDueDateInThePastIsRejected() PASSED
...
TaskTest > aDoneTaskCannotBeReassigned() PASSED

BUILD SUCCESSFUL in 20s`,
          caption: 'Seventeen tests (trimmed). The repository and unit tests didn\'t change: they never went through HTTP.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check it works:** an anonymous `GET /api/projects` is `401` with a Problem Details body; a login returns a token; Karim\'s `PUT` on Amal\'s project is `403`; Amal\'s is `200`.',
            '`curl localhost:8080/actuator/health` still answers `{"groups":["liveness","readiness"],"status":"UP"}` without a token.',
            'The startup log has no "Using generated security password" line: your `JwtDecoder` replaced Boot\'s default user.',
            'Remove `@Import(SecurityConfig.class)` from `TaskControllerTest` and run it: `withoutATokenTheAnswerIs401ProblemDetails` fails with `[Media type] expected: application/problem+json but was: null`. Boot\'s default chain still answers `401`, but with none of your rules or bodies. Put it back.',
          ],
        },
        {
          type: 'callout',
          kind: 'tip',
          title: 'You built / Next',
          text: '**You built** authentication and authorization: hashed passwords, a login that issues one-hour HS256 JWTs, a stateless resource server, ownership enforced on the service with `@PreAuthorize`, 401/403 as Problem Details, and tests that send tokens. Commit: `git add . && git commit -m "Add JWT security and project ownership"` (check that `.env` is not staged). **Next**, in [Pagination and filtering](/build/pagination-and-filtering/), the task list learns to page, sort and filter.',
        },
      ],
    },
  ],
  takeaways: [
    'Passwords are stored as `{bcrypt}` hashes from `DelegatingPasswordEncoder`; response records have no field for them and request records hide them in `toString()`.',
    'A self-issuing API needs a `JwtEncoder` and a `JwtDecoder` built from one secret of at least 256 bits, read from the environment and never committed.',
    'A token API is stateless with CSRF off; `anyRequest().authenticated()` as the last rule denies by default.',
    'Map a `roles` claim to `ROLE_` authorities with a `JwtAuthenticationConverter`, or `hasRole(...)` never matches.',
    'Data-dependent rules go on service methods with `@PreAuthorize` and a small authorization bean; the advice must rethrow security exceptions so Spring Security answers 401/403.',
    'A JWT is a snapshot: role changes apply at the next login, so keep access tokens short-lived.',
  ],
  interview: [
    {
      q: 'How does a Spring Boot API validate a JWT on each request?',
      a: 'With `oauth2ResourceServer().jwt()`, the `BearerTokenAuthenticationFilter` extracts the token from the `Authorization` header and passes it to a `JwtDecoder`, which checks the signature, `exp`/`nbf` and, if configured, the issuer. A `JwtAuthenticationConverter` turns claims into authorities, and the resulting `JwtAuthenticationToken` goes into the `SecurityContext` for the rest of the request. No session is created, so each request stands alone. A failure goes to the authentication entry point and becomes a `401` with `WWW-Authenticate: Bearer`.',
    },
    {
      q: 'Why can you disable CSRF protection for this API, and when couldn\'t you?',
      a: 'CSRF exploits credentials that the browser attaches automatically, like session cookies, to requests triggered by another site. A bearer token in the `Authorization` header is added by the client\'s JavaScript, which another origin can\'t do, so there is nothing to forge. If the token were stored in a cookie, or the API also used session login, the browser would send it automatically again and CSRF protection would be needed.',
    },
    {
      q: 'HS256 or RS256 for your tokens?',
      a: 'HS256 uses one shared secret to sign and verify, which is fine when a single service issues and validates its own tokens, as here. Anyone who can verify can also mint tokens, so as soon as another service needs to validate them I switch to an asymmetric algorithm such as RS256 or ES256: the issuer keeps the private key and publishes the public key, often as a JWKS endpoint. With an external identity provider, the API only needs the issuer URI and validates against its JWKS.',
    },
    {
      q: 'Where do you put "only the owner of a project can edit it"?',
      a: 'Not only in URL rules, because it depends on data. I put `@PreAuthorize("hasRole(\'ADMIN\') or @projectAccess.isOwner(#id, authentication)")` on the service method and keep the rule in a plain bean that loads the owner id, so it is unit-testable and every caller of the service gets it. I watch for self-invocation, which bypasses the proxy, and make sure my exception handler doesn\'t turn the `AccessDeniedException` into a `500`.',
    },
  ],
  quiz: [
    {
      q: 'A token contains `"roles": ["ADMIN"]` and the default `JwtAuthenticationConverter` is used. Does `@PreAuthorize("hasRole(\'ADMIN\')")` pass?',
      options: [
        'Yes, Spring reads the `roles` claim',
        'No: the default converter reads `scope`/`scp` and adds `SCOPE_`, so there is no `ROLE_ADMIN` authority',
        'Yes, but only with `@EnableMethodSecurity(roles = true)`',
        'No, roles can\'t come from a JWT',
      ],
      answer: 1,
      explain: 'By default authorities come from the `scope` claim with the `SCOPE_` prefix. TaskFlow\'s converter reads `roles` and adds `ROLE_`, which is the prefix `hasRole` expects.',
    },
    {
      q: 'Karim is made admin in the database. What does his token from this morning say?',
      options: [
        '`ADMIN`: the resource server reloads the user on each request',
        '`USER`, until he logs in again or the token expires',
        'It becomes invalid immediately',
        'Both roles',
      ],
      answer: 1,
      explain: 'The roles are claims signed into the token at login. The resource server only checks the signature and the dates; it doesn\'t look at the database. That is why access tokens are short-lived.',
    },
    {
      q: 'Without the `security(...)` rethrow handler in `ApiExceptionHandler`, what does a non-owner get for `PUT /api/projects/1`?',
      options: ['`403`', '`401`', '`500`, from the catch-all `Exception` handler', '`200`, the check is skipped'],
      answer: 2,
      explain: '`@PreAuthorize` throws `AccessDeniedException` inside Spring MVC, so the advice sees it first, and the closest matching handler is the catch-all. Rethrowing lets the exception reach Spring Security\'s `ExceptionTranslationFilter`, which answers `403`.',
    },
    {
      q: 'Why does `TokenService.login` run `passwordEncoder.matches` even when the email is unknown?',
      options: [
        'bcrypt requires it to warm up',
        'So that unknown emails and wrong passwords take the same time and an attacker can\'t list existing accounts',
        'To create the user automatically',
        'It doesn\'t matter, it is only for logging',
      ],
      answer: 1,
      explain: 'A bcrypt check takes tens of milliseconds. Skipping it for unknown emails would make those answers measurably faster, which leaks who is registered even though the response body is the same.',
    },
  ],
  sources: [
    {
      title: 'Spring Security reference: OAuth 2.0 Resource Server JWT',
      url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html',
    },
    {
      title: 'Spring Security reference: Method Security',
      url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html',
    },
    {
      title: 'Spring Security reference: Password Storage',
      url: 'https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html',
    },
    { title: 'RFC 7519: JSON Web Token (JWT)', url: 'https://www.rfc-editor.org/rfc/rfc7519' },
    { title: 'RFC 6750: Bearer Token Usage', url: 'https://www.rfc-editor.org/rfc/rfc6750' },
  ],
  related: ['spring/security-architecture', 'spring/authentication-and-passwords', 'spring/jwt-resource-server', 'spring/method-security', 'spring/web-layer-tests'],
  glossary: [
    {
      term: 'Resource server',
      definition: 'In OAuth 2.0, the API that accepts access tokens: it validates each bearer token and authorizes the request from its claims, without handling logins itself.',
    },
    {
      term: 'HS256',
      definition: 'HMAC with SHA-256, a JWT signature algorithm that uses one shared secret both to sign and to verify tokens.',
    },
  ],
};

export default lesson;
