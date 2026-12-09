import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/api/api_client.dart';

class SolicitudRepository {
  final ApiClient _api;
  SolicitudRepository(this._api);

  /// Solicitud activa del pasajero, o null si no tiene.
  Future<Map<String, dynamic>?> activa() async {
    final r = await _api.get('/api/solicitudes/mia/activa');
    return r is Map ? Map<String, dynamic>.from(r) : null;
  }

  Future<List<dynamic>> zonas() async =>
      await _api.get('/api/tarifas/zonas') as List<dynamic>;

  Future<Map<String, dynamic>> tarifa(double lat, double lng) async {
    final r = await _api.get('/api/tarifas/consulta',
        query: {'lat': lat, 'lng': lng});
    return Map<String, dynamic>.from(r as Map);
  }

  /// Ruta más corta calculada por el servidor con pgRouting.
  Future<Map<String, dynamic>> ruta(double origenLat, double origenLng,
      double destinoLat, double destinoLng) async {
    final r = await _api.get('/api/rutas', query: {
      'origenLat': origenLat,
      'origenLng': origenLng,
      'destinoLat': destinoLat,
      'destinoLng': destinoLng,
    });
    return Map<String, dynamic>.from(r as Map);
  }

  Future<void> pedir({
    required double origenLat,
    required double origenLng,
    required double destinoLat,
    required double destinoLng,
    String? tipoMovil,
    required bool llevaEquipaje,
  }) async {
    await _api.post('/api/solicitudes', body: {
      'origen': {'lat': origenLat, 'lng': origenLng},
      'destino': {'lat': destinoLat, 'lng': destinoLng},
      'tipoMovilExigido': tipoMovil,
      'llevaEquipaje': llevaEquipaje,
    });
  }

  Future<bool> cancelar(Object idSolicitud, String motivo) async {
    final r = await _api.post('/api/solicitudes/$idSolicitud/cancelar',
        body: {'motivo': motivo});
    return r is Map && r['cuentaBloqueada'] == true;
  }
}

final solicitudRepositoryProvider = Provider<SolicitudRepository>(
  (ref) => SolicitudRepository(ref.watch(apiClientProvider)),
);