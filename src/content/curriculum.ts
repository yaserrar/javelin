import type { TrackId } from './schema';

// The order and titles of everything (spec §8). A lesson file must exist for every entry
// (`src/content/lessons/<track>/<slug>.ts`); `tests/content.test.ts` checks both directions.

export type LessonRef = { slug: string; title: string };
export type Module = { id: string; title: string; lessons: LessonRef[] };
export type Track = {
  id: TrackId;
  title: string;
  /** Short name for tabs and breadcrumbs. */
  short: string;
  /** One sentence for the home roadmap and the track page. */
  tagline: string;
  modules: Module[];
};

export const curriculum: Track[] = [
  {
    id: 'java',
    title: 'Modern Java',
    short: 'Java',
    tagline: 'The language itself, Java 21, taught for someone who already thinks in TypeScript.',
    modules: [
      {
        id: 'getting-started',
        title: 'Getting started',
        lessons: [
          { slug: 'jdk-jvm-jre', title: 'The JDK, the JRE and the JVM' },
          { slug: 'first-program', title: 'Your first program, and how Java runs it' },
          { slug: 'java-for-ts-devs', title: 'Java for TypeScript developers' },
        ],
      },
      {
        id: 'basics',
        title: 'Language basics',
        lessons: [
          { slug: 'types-and-variables', title: 'Types and variables' },
          { slug: 'strings', title: 'Strings' },
          { slug: 'control-flow', title: 'Control flow and switch expressions' },
          { slug: 'methods', title: 'Methods' },
          { slug: 'arrays', title: 'Arrays' },
        ],
      },
      {
        id: 'oop',
        title: 'Object-oriented Java',
        lessons: [
          { slug: 'classes-and-objects', title: 'Classes and objects' },
          { slug: 'packages-and-access', title: 'Packages and access modifiers' },
          { slug: 'static-and-final', title: 'static and final' },
          { slug: 'inheritance-and-polymorphism', title: 'Inheritance and polymorphism' },
          { slug: 'abstract-classes-and-interfaces', title: 'Abstract classes and interfaces' },
          { slug: 'records', title: 'Records' },
          { slug: 'enums', title: 'Enums' },
          { slug: 'equals-hashcode-tostring', title: 'equals, hashCode and toString' },
          { slug: 'sealed-and-pattern-matching', title: 'Sealed types and pattern matching' },
        ],
      },
      {
        id: 'core-apis',
        title: 'Core APIs',
        lessons: [
          { slug: 'exceptions', title: 'Exceptions' },
          { slug: 'generics', title: 'Generics' },
          { slug: 'collections', title: 'Collections' },
          { slug: 'comparators-and-sorting', title: 'Comparators and sorting' },
          { slug: 'lambdas', title: 'Lambdas and functional interfaces' },
          { slug: 'streams', title: 'Streams' },
          { slug: 'optional', title: 'Optional' },
          { slug: 'date-and-time', title: 'Dates and times' },
          { slug: 'immutability', title: 'Immutability' },
        ],
      },
      {
        id: 'concurrency-jvm',
        title: 'Concurrency and the JVM',
        lessons: [
          { slug: 'threads-and-synchronization', title: 'Threads and synchronization' },
          { slug: 'executors-and-completablefuture', title: 'Executors and CompletableFuture' },
          { slug: 'virtual-threads', title: 'Virtual threads' },
          { slug: 'memory-and-gc', title: 'Memory and garbage collection' },
        ],
      },
      {
        id: 'tooling',
        title: 'Tooling and testing',
        lessons: [
          { slug: 'build-tools-maven-gradle', title: 'Build tools: Maven and Gradle' },
          { slug: 'testing-junit', title: 'Testing with JUnit' },
          { slug: 'mockito-and-assertj', title: 'Mockito and AssertJ' },
        ],
      },
    ],
  },
  {
    id: 'principles',
    title: 'Design principles',
    short: 'Principles',
    tagline: 'SOLID, design patterns and architecture, in Java: what interviewers mean when they ask.',
    modules: [
      {
        id: 'solid',
        title: 'SOLID',
        lessons: [
          { slug: 'single-responsibility', title: 'Single responsibility' },
          { slug: 'open-closed', title: 'Open/closed' },
          { slug: 'liskov-substitution', title: 'Liskov substitution' },
          { slug: 'interface-segregation', title: 'Interface segregation' },
          { slug: 'dependency-inversion', title: 'Dependency inversion' },
        ],
      },
      {
        id: 'design',
        title: 'Design fundamentals',
        lessons: [
          { slug: 'dry-kiss-yagni', title: 'DRY, KISS and YAGNI' },
          { slug: 'composition-over-inheritance', title: 'Composition over inheritance' },
          { slug: 'coupling-and-cohesion', title: 'Coupling and cohesion' },
          { slug: 'clean-code', title: 'Clean code' },
        ],
      },
      {
        id: 'patterns',
        title: 'Design patterns',
        lessons: [
          { slug: 'builder', title: 'Builder' },
          { slug: 'factory', title: 'Factory' },
          { slug: 'strategy', title: 'Strategy' },
          { slug: 'template-method', title: 'Template method' },
          { slug: 'observer', title: 'Observer' },
          { slug: 'decorator-and-proxy', title: 'Decorator and proxy' },
          { slug: 'singleton', title: 'Singleton' },
          { slug: 'adapter', title: 'Adapter' },
        ],
      },
      {
        id: 'architecture',
        title: 'Architecture',
        lessons: [
          { slug: 'layered-architecture', title: 'Layered architecture' },
          { slug: 'hexagonal-architecture', title: 'Hexagonal architecture' },
          { slug: 'rest-api-design', title: 'REST API design' },
        ],
      },
    ],
  },
  {
    id: 'spring',
    title: 'Spring Boot',
    short: 'Spring',
    tagline: 'How Spring works under the annotations, then web, data, security, testing and production.',
    modules: [
      {
        id: 'foundations',
        title: 'Foundations',
        lessons: [
          { slug: 'spring-for-nestjs-developers', title: 'Spring for NestJS developers' },
          { slug: 'ioc-and-dependency-injection', title: 'IoC and dependency injection' },
          { slug: 'beans-and-scopes', title: 'Beans, scopes and lifecycle' },
          { slug: 'configuration-and-profiles', title: 'Configuration and profiles' },
          { slug: 'auto-configuration-and-starters', title: 'Auto-configuration and starters' },
          { slug: 'project-structure', title: 'Project structure' },
        ],
      },
      {
        id: 'web',
        title: 'Web and REST',
        lessons: [
          { slug: 'rest-controllers', title: 'REST controllers' },
          { slug: 'request-data', title: 'Reading request data' },
          { slug: 'responses-and-status-codes', title: 'Responses and status codes' },
          { slug: 'dtos-and-mapping', title: 'DTOs and mapping' },
          { slug: 'validation', title: 'Validation' },
          { slug: 'error-handling', title: 'Error handling' },
          { slug: 'openapi', title: 'OpenAPI documentation' },
          { slug: 'http-clients', title: 'Calling other APIs' },
        ],
      },
      {
        id: 'data',
        title: 'Data and JPA',
        lessons: [
          { slug: 'jpa-entities', title: 'JPA entities' },
          { slug: 'spring-data-repositories', title: 'Spring Data repositories' },
          { slug: 'relationships', title: 'Relationships' },
          { slug: 'fetching-and-n-plus-one', title: 'Fetching and the N+1 problem' },
          { slug: 'transactions', title: 'Transactions' },
          { slug: 'flyway-migrations', title: 'Database migrations with Flyway' },
          { slug: 'pagination-and-sorting', title: 'Pagination and sorting' },
        ],
      },
      {
        id: 'security',
        title: 'Security',
        lessons: [
          { slug: 'security-architecture', title: 'How Spring Security works' },
          { slug: 'authentication-and-passwords', title: 'Authentication and passwords' },
          { slug: 'jwt-resource-server', title: 'JWT and the resource server' },
          { slug: 'method-security', title: 'Authorization and method security' },
        ],
      },
      {
        id: 'testing',
        title: 'Testing',
        lessons: [
          { slug: 'testing-strategy', title: 'A testing strategy for Spring apps' },
          { slug: 'web-layer-tests', title: 'Web layer tests' },
          { slug: 'data-layer-tests', title: 'Data layer tests' },
          { slug: 'integration-tests-testcontainers', title: 'Integration tests and Testcontainers' },
        ],
      },
      {
        id: 'production',
        title: 'Production',
        lessons: [
          { slug: 'logging', title: 'Logging' },
          { slug: 'actuator-and-observability', title: 'Actuator and observability' },
          { slug: 'caching', title: 'Caching' },
          { slug: 'async-and-scheduling', title: 'Async work and scheduling' },
          { slug: 'docker-packaging', title: 'Packaging and Docker' },
        ],
      },
    ],
  },
  {
    id: 'build',
    title: 'Build your first API',
    short: 'Build',
    tagline: 'One project, start to finish: TaskFlow, a task tracker API built, tested, secured and shipped.',
    modules: [
      {
        id: 'taskflow',
        title: 'TaskFlow, step by step',
        lessons: [
          { slug: 'project-setup', title: '1 · Create the project' },
          { slug: 'domain-and-migrations', title: '2 · Domain model and migrations' },
          { slug: 'repositories', title: '3 · Repositories' },
          { slug: 'services-and-dtos', title: '4 · Services and DTOs' },
          { slug: 'controllers-and-validation', title: '5 · Controllers and validation' },
          { slug: 'error-handling', title: '6 · Error handling' },
          { slug: 'tests', title: '7 · Tests' },
          { slug: 'security', title: '8 · Security' },
          { slug: 'pagination-and-filtering', title: '9 · Pagination and filtering' },
          { slug: 'ship-it', title: '10 · Ship it' },
        ],
      },
    ],
  },
];
