import 'package:flutter_riverpod/flutter_riverpod.dart';

enum Rol { pasajero, conductor, operador, directivo }

class Sesion {
  final String token;
  final String nombre;
  final Rol rol;
  const Sesion({required this.token, required this.nombre, required this.rol});
}

class SesionNotifier extends Notifier<Sesion?> {
  @override
  Sesion? build() => null;

  void iniciar(Sesion sesion) => state = sesion;
  void cerrar() => state = null;
}

final sesionProvider =
    NotifierProvider<SesionNotifier, Sesion?>(SesionNotifier.new);