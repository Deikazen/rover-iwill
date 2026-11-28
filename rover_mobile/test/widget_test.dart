import 'package:flutter_test/flutter_test.dart';
import 'package:rover_mobile/main.dart';

void main() {
  testWidgets('ROVER IWILL dashboard renders', (WidgetTester tester) async {
    await tester.pumpWidget(const RoverApp());

    expect(find.text('ROVER IWILL'), findsOneWidget);
    expect(find.text('KONTROL ROVER'), findsOneWidget);
    expect(find.text('EMERGENCY STOP'), findsOneWidget);
  });
}
