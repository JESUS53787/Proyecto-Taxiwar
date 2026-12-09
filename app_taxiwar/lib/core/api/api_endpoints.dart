class ApiEndpoints {
  // Emulador de Android: 10.0.2.2
  // Simulador iOS, escritorio o web: localhost
  // Celular físico (mismo wifi que tu PC): la IP de tu PC, p. ej. http://192.168.1.10:3000
  static const String baseUrl = 'http://192.168.1.13:3000';

  // Usuarios
  static const String login = '/api/usuarios/login';
  static const String registro = '/api/usuarios/registro';
  static const String yo = '/api/usuarios/yo';

  // Para las pantallas que siguen
  static const String conductores = '/api/flota/conductores';
  static const String vehiculos = '/api/flota/vehiculos';
  static const String turnos = '/api/flota/turnos';
  static const String zonas = '/api/tarifas/zonas';
  static const String parametros = '/api/parametros';
  static const String solicitudes = '/api/solicitudes';
  static const String viajes = '/api/viajes';
  static const String unidades = '/api/tiempo-real/unidades';
}