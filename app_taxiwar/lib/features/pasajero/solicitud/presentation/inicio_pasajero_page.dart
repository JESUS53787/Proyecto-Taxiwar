import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../../../../core/api/api_exception.dart';
import '../data/solicitud_repository.dart';

class InicioPasajeroPage extends ConsumerStatefulWidget {
  const InicioPasajeroPage({super.key});

  @override
  ConsumerState<InicioPasajeroPage> createState() => _InicioPasajeroState();
}

class _InicioPasajeroState extends ConsumerState<InicioPasajeroPage> {
  Timer? _reloj;
  final _mapa = MapController();
  LatLng? _yo; // ubicación del pasajero
  bool _ubicando = false;
  List<LatLng> _ruta = [];
  String? _infoRuta;
  Map<String, dynamic>? _solicitud;
  Map<String, dynamic>? _tarifa;
  LatLng? _centro;
  LatLng? _origen;
  LatLng? _destino;
  String? _tipo; // null = cualquiera
  bool _equipaje = false;
  bool _cargando = true;
  bool _enviando = false;

  SolicitudRepository get _repo => ref.read(solicitudRepositoryProvider);

  @override
  void initState() {
    super.initState();
    _iniciar();
  }

  @override
  void dispose() {
    _reloj?.cancel();
    _mapa.dispose();
    super.dispose();
  }

  Future<void> _iniciar() async {
    _reloj?.cancel();
    setState(() => _cargando = true);
    try {
      final zonas = await _repo.zonas();
      _centro = _centroDeZona(zonas);
      _solicitud = await _repo.activa();
      // Consulta el estado cada 5 segundos
      _reloj = Timer.periodic(const Duration(seconds: 5), (_) => _refrescar());
    } on ApiException catch (e) {
      _aviso(e.mensaje);
    }
    if (mounted) setState(() => _cargando = false);
  }

  // Centra el mapa en la primera zona activa (GeoJSON usa [lng, lat])
  LatLng? _centroDeZona(List<dynamic> zonas) {
    for (final z in zonas) {
      if (z['activa'] != true) continue;
      final puntos = z['poligono']['coordinates'][0] as List;
      var lat = 0.0, lng = 0.0;
      for (final p in puntos) {
        lng += (p[0] as num).toDouble();
        lat += (p[1] as num).toDouble();
      }
      return LatLng(lat / puntos.length, lng / puntos.length);
    }
    return null;
  }

  Future<void> _refrescar() async {
    try {
      final s = await _repo.activa();
      if (mounted) setState(() => _solicitud = s);
    } on ApiException {
      // Fallo momentáneo: se reintenta en el siguiente ciclo
    }
  }

  void _aviso(String texto) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(texto)));
  }

  Future<void> _marcar(LatLng punto) async {
    if (_origen != null) {
      setState(() => _destino = punto);
      await _trazarRuta();
      return;
    }
    try {
      final t = await _repo.tarifa(punto.latitude, punto.longitude);
      if (mounted) {
        setState(() {
          _origen = punto;
          _tarifa = t;
        });
      }
    } on ApiException catch (e) {
      _aviso(e.mensaje); // p. ej. fuera de las zonas de servicio
    }
  }

  // Pide el permiso, centra el mapa y marca el origen donde está el pasajero
  Future<void> _ubicarme() async {
    if (_ubicando) return;
    setState(() => _ubicando = true);
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        _aviso('Activa la ubicación (GPS) del celular y toca el botón otra vez');
        return;
      }
      var permiso = await Geolocator.checkPermission();
      if (permiso == LocationPermission.denied) {
        permiso = await Geolocator.requestPermission();
      }
      if (permiso == LocationPermission.deniedForever) {
        _aviso('Permite la ubicación en los ajustes de la app');
        await Geolocator.openAppSettings();
        return;
      }
      if (permiso == LocationPermission.denied) {
        _aviso('Sin permiso: marca tu origen tocando el mapa');
        return;
      }
      // Acerca el mapa de inmediato mientras el GPS busca la posición exacta
      final ultima = await Geolocator.getLastKnownPosition();
      if (ultima != null && mounted && _solicitud == null) {
        _mapa.move(LatLng(ultima.latitude, ultima.longitude), 16);
      }
      final p = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
      if (!mounted || _solicitud != null) return;
      final punto = LatLng(p.latitude, p.longitude);
      setState(() => _yo = punto);
      _mapa.move(punto, 16);
      if (_origen == null) await _marcar(punto);
    } catch (_) {
      _aviso('No se pudo obtener tu ubicación. Inténtalo otra vez');
    } finally {
      if (mounted) setState(() => _ubicando = false);
    }
  }

  void _zoom(double paso) {
    final c = _mapa.camera;
    _mapa.move(c.center, (c.zoom + paso).clamp(3.0, 19.0).toDouble());
  }

  Widget _boton(String id, IconData icono, VoidCallback? accion) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: FloatingActionButton.small(
          heroTag: id,
          onPressed: accion,
          child: Icon(icono),
        ),
      );

  // Ruta más corta calculada por nuestro servidor
  Future<void> _trazarRuta() async {
    final o = _origen!, d = _destino!;
    setState(() {
      _ruta = [];
      _infoRuta = 'Calculando ruta...';
    });
    List<LatLng> puntos = [];
    String info;
    try {
      final r = await _repo.ruta(
          o.latitude, o.longitude, d.latitude, d.longitude);
      puntos = [
        for (final p in r['puntos'] as List)
          LatLng((p['lat'] as num).toDouble(), (p['lng'] as num).toDouble()),
      ];
      info = 'Ruta más corta: ${r['distanciaKm']} km, aprox. ${r['minutos']} min';
    } on ApiException catch (e) {
      info = '${e.mensaje} (igual puedes pedir el taxi)';
    }
    // Se descarta si el pasajero cambió los puntos mientras se calculaba
    if (!mounted || _origen != o || _destino != d) return;
    setState(() {
      _ruta = puntos;
      _infoRuta = info;
    });
  }

  void _limpiar() => setState(() {
        _ruta = [];
        _infoRuta = null;
        _origen = null;
        _destino = null;
        _tarifa = null;
      });

  Future<void> _pedir() async {
    setState(() => _enviando = true);
    try {
      await _repo.pedir(
        origenLat: _origen!.latitude,
        origenLng: _origen!.longitude,
        destinoLat: _destino!.latitude,
        destinoLng: _destino!.longitude,
        tipoMovil: _tipo,
        llevaEquipaje: _equipaje,
      );
      _limpiar();
      await _refrescar();
    } on ApiException catch (e) {
      _aviso(e.mensaje);
    }
    if (mounted) setState(() => _enviando = false);
  }

  Future<void> _cancelar() async {
    final si = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('¿Cancelar el taxi?'),
        content: const Text('Demasiadas cancelaciones bloquean tu cuenta.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('No')),
          FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Sí, cancelar')),
        ],
      ),
    );
    if (si != true || !mounted) return;
    try {
      final bloqueada = await _repo.cancelar(
          _solicitud!['id_solicitud'] as Object, 'Cancelado por el pasajero');
      if (bloqueada) _aviso('Tu cuenta quedó bloqueada. Llama a la central.');
      await _refrescar();
    } on ApiException catch (e) {
      _aviso(e.mensaje);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_cargando) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Taxiwar')),
      body: SafeArea(
        child: _solicitud != null
            ? _estado(_solicitud!)
            : _centro == null
                ? Center(
                    child: FilledButton(
                        onPressed: _iniciar,
                        child: const Text('Sin zonas o sin conexión. Reintentar')),
                  )
                : _formulario(),
      ),
    );
  }

  Widget _formulario() {
    return Column(
      children: [
        Expanded(
          child: Stack(
            children: [
              FlutterMap(
                  mapController: _mapa,
                  options: MapOptions(
                    onMapReady: _ubicarme,
                    minZoom: 3,
                    maxZoom: 19,
                    initialCenter: _centro!,
                    initialZoom: 14,
                    onTap: (_, punto) => _marcar(punto),
                  ),
                  children: [
                    TileLayer(
                      urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'com.taxiwar.app',
                    ),
                    if (_ruta.isNotEmpty)
                      PolylineLayer(polylines: [
                        Polyline(
                            points: _ruta, strokeWidth: 5, color: Colors.blue),
                      ]),
                    MarkerLayer(markers: [
                      if (_yo != null)
                        Marker(
                          point: _yo!,
                          child: const Icon(Icons.my_location, color: Colors.blue),
                        ),
                      if (_origen != null) _pin(_origen!, Colors.green),
                      if (_destino != null) _pin(_destino!, Colors.red),
                    ]),
                    const SimpleAttributionWidget(
                        source: Text('OpenStreetMap contributors')),
                  ],
                ),
              Positioned(
                right: 12,
                top: 12,
                child: Column(
                  children: [
                    _boton('acercar', Icons.add, () => _zoom(1)),
                    _boton('alejar', Icons.remove, () => _zoom(-1)),
                    _boton('ubicarme', Icons.my_location,
                        _ubicando ? null : _ubicarme),
                  ],
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(_origen == null
                  ? 'Toca el mapa para marcar dónde te recogen'
                  : _destino == null
                      ? 'Ahora toca tu destino'
                      : 'Listo para pedir'),
              if (_infoRuta != null) Text(_infoRuta!),
              if (_tarifa != null)
                Text(_tarifa!['rango_min'] == null
                    ? 'Zona ${_tarifa!['zona']}: sin tarifa vigente'
                    : 'Zona ${_tarifa!['zona']}: ${_tarifa!['rango_min']} a ${_tarifa!['rango_max']} Bs'),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                children: [
                  for (final op in const [
                    (null, 'Cualquiera'),
                    ('auto', 'Auto'),
                    ('vagoneta', 'Vagoneta'),
                  ])
                    ChoiceChip(
                      label: Text(op.$2),
                      selected: _tipo == op.$1,
                      onSelected: (_) => setState(() => _tipo = op.$1),
                    ),
                ],
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Llevo equipaje'),
                value: _equipaje,
                onChanged: (v) => setState(() => _equipaje = v),
              ),
              FilledButton(
                onPressed:
                    _origen == null || _destino == null || _enviando
                        ? null
                        : _pedir,
                child: Text(_enviando ? 'Pidiendo...' : 'PEDIR TAXI'),
              ),
              if (_origen != null)
                TextButton(
                    onPressed: _limpiar,
                    child: const Text('Marcar de nuevo')),
            ],
          ),
        ),
      ],
    );
  }

  Marker _pin(LatLng punto, Color color) => Marker(
        point: punto,
        width: 40,
        height: 40,
        alignment: Alignment.topCenter,
        child: Icon(Icons.location_on, color: color, size: 40),
      );

  Widget _estado(Map<String, dynamic> s) {
    final estado = s['estado'] as String;
    // Los datos del conductor llegan solo cuando él ya aceptó
    final hayConductor = s['conductor'] != null;
    final titulo = switch (estado) {
      'aceptada' => 'Tu taxi está en camino',
      'en_curso' => 'Viaje en curso',
      _ => hayConductor ? 'Conductor encontrado' : 'Buscando conductor...',
    };
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Text(titulo, style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 16),
            if (!hayConductor) const CircularProgressIndicator(),
            if (hayConductor)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.local_taxi),
                  title: Text('${s['conductor']}'),
                  subtitle: Text(
                      'Móvil ${s['nro_movil']} · Placa ${s['placa']}\n'
                      'Calificación: ${s['calificacion_promedio'] ?? 'sin datos'}'),
                ),
              ),
            if (s['tarifa_pactada'] != null)
              Text('Tarifa acordada: ${s['tarifa_pactada']} Bs'),
            const SizedBox(height: 24),
            if (estado != 'en_curso')
              OutlinedButton(
                  onPressed: _cancelar, child: const Text('Cancelar')),
          ],
        ),
      ),
    );
  }
}