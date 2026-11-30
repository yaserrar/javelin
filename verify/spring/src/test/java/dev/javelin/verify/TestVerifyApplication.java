package dev.javelin.verify;

import org.springframework.boot.SpringApplication;

public class TestVerifyApplication {

	public static void main(String[] args) {
		SpringApplication.from(VerifyApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
