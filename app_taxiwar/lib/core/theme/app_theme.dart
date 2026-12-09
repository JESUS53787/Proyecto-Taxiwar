import 'package:flutter/material.dart';

class AppColores {
  static const amarillo = Color(0xFFFFC107);
  static const negro = Color(0xFF121212);
  static const gris = Color(0xFF1E1E1E);
}

class AppTheme {
  static ThemeData get oscuro {
    const esquema = ColorScheme.dark(
      primary: AppColores.amarillo,
      onPrimary: AppColores.negro,
      secondary: AppColores.amarillo,
      onSecondary: AppColores.negro,
      surface: AppColores.negro,
      onSurface: Colors.white,
      error: Color(0xFFFF6B6B),
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: esquema,
      scaffoldBackgroundColor: AppColores.negro,
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColores.negro,
        foregroundColor: AppColores.amarillo,
        centerTitle: true,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: AppColores.amarillo,
          foregroundColor: AppColores.negro,
          minimumSize: const Size.fromHeight(48),
          textStyle: const TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(foregroundColor: AppColores.amarillo),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColores.gris,
        labelStyle: const TextStyle(color: Colors.white70),
        floatingLabelStyle: const TextStyle(color: AppColores.amarillo),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: Colors.white24),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColores.amarillo, width: 2),
        ),
      ),
    );
  }
}