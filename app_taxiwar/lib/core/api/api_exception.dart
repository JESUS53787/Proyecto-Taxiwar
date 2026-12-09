class ApiException implements Exception {
  final int? codigo;
  final String mensaje;
  const ApiException(this.mensaje, {this.codigo});

  @override
  String toString() => mensaje;
}